import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  signOut as firebaseSignOut,
  updateProfile,
  sendEmailVerification,
  type User,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  BOOTSTRAPPED_OWNER_EMAIL,
  testFirestoreConnection,
} from '../lib/firebase';
import { linkInvitedStaffOnSignIn } from '../lib/store';
import { normalizeEmail } from '../lib/validation';
import { isOwnerOrAdminRole, type UserRole } from '../types';

export type AuthStatus =
  | 'loading'
  | 'signed_out'
  | 'needs_verification'
  | 'unauthorized'
  | 'disabled'
  | 'authorized';

const EMAIL_LINK_STORAGE_KEY = 'well_stitch_email_link_address';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authStatus: AuthStatus;
  role: UserRole | null;
  staffDisplayName: string | null;
  isAuthorizedTeam: boolean;
  isOwner: boolean;
  justLinkedNotice: string | null;
  clearJustLinkedNotice: () => void;
  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  registerEmail: (email: string, password: string, displayName: string) => Promise<void>;
  sendEmailSignInLink: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<AuthStatus>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [role, setRole] = useState<UserRole | null>(null);
  const [staffDisplayName, setStaffDisplayName] = useState<string | null>(null);
  const [justLinkedNotice, setJustLinkedNotice] = useState<string | null>(null);
  const resolveSeqRef = useRef(0);

  const clearAuthState = useCallback(() => {
    setRole(null);
    setStaffDisplayName(null);
    setAuthStatus('signed_out');
    setJustLinkedNotice(null);
  }, []);

  const resolveRole = useCallback(
    async (currentUser: User | null, options?: { forceTokenRefresh?: boolean }): Promise<AuthStatus> => {
      const seq = ++resolveSeqRef.current;

      if (!currentUser) {
        if (resolveSeqRef.current === seq) {
          clearAuthState();
        }
        return 'signed_out';
      }

      try {
        if (options?.forceTokenRefresh) {
          await currentUser.reload();
          await currentUser.getIdToken(true);
        }
      } catch {
        // Non-fatal on weak/offline networks — continue with current cached token
      }

      const activeUser = auth.currentUser || currentUser;
      const email = normalizeEmail(activeUser.email || '');

      if (!email) {
        if (resolveSeqRef.current === seq) {
          setRole(null);
          setStaffDisplayName(null);
          setAuthStatus('unauthorized');
        }
        return 'unauthorized';
      }

      // Bootstrapped Owner shortcut (verified email matches shop owner)
      if (email === normalizeEmail(BOOTSTRAPPED_OWNER_EMAIL) && activeUser.emailVerified) {
        if (resolveSeqRef.current === seq) {
          setRole('owner');
          setStaffDisplayName(activeUser.displayName || 'Shop Owner');
          setAuthStatus('authorized');
        }
        return 'authorized';
      }

      // Email/Password users must verify their email before email-allowlist UID auto-linking
      // (Google sign-in and Email Link sign-in are already verified by Firebase Auth.)
      if (!activeUser.emailVerified) {
        if (resolveSeqRef.current === seq) {
          setRole(null);
          setStaffDisplayName(activeUser.displayName || null);
          setAuthStatus('needs_verification');
        }
        return 'needs_verification';
      }

      // Atomic lookup of staff/{uid} or auto-link from staff_invites/{normalizedEmail}
      const res = await linkInvitedStaffOnSignIn({
        uid: activeUser.uid,
        email,
        fallbackName: activeUser.displayName || undefined,
      });

      if (resolveSeqRef.current !== seq) {
        return res.status;
      }

      if (res.status === 'authorized' && res.role) {
        setRole(res.role);
        setStaffDisplayName(res.displayName || activeUser.displayName || email.split('@')[0]);
        setAuthStatus('authorized');
        if (res.justLinked) {
          setJustLinkedNotice(`Welcome ${res.displayName || email}! Your staff account is now linked and active.`);
        }
        return 'authorized';
      }

      setRole(null);
      setStaffDisplayName(activeUser.displayName || null);
      const nextStatus: AuthStatus = res.status === 'disabled' ? 'disabled' : 'unauthorized';
      setAuthStatus(nextStatus);
      return nextStatus;
    },
    [clearAuthState],
  );

  // Handle incoming Firebase Email Link (passwordless sign-in) once on startup
  useEffect(() => {
    const completeEmailLinkIfPresent = async () => {
      if (typeof window === 'undefined') return;
      if (!isSignInWithEmailLink(auth, window.location.href)) return;

      let emailForLink = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || '';
      if (!emailForLink) {
        const params = new URLSearchParams(window.location.search);
        emailForLink = params.get('email') || '';
      }
      if (!emailForLink) {
        return;
      }

      try {
        await signInWithEmailLink(auth, normalizeEmail(emailForLink), window.location.href);
        window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
        // Remove query params cleanly without reloading
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch (error) {
        console.warn('Email link sign-in failed:', error);
      }
    };
    completeEmailLinkIfPresent();
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      await resolveRole(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, [resolveRole]);

  const signInGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
  }, []);

  const registerEmail = useCallback(async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, normalizeEmail(email), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // non-fatal; user can resend from the verification screen
    }
  }, []);

  const sendEmailSignInLink = useCallback(async (email: string) => {
    const normalized = normalizeEmail(email);
    const continueUrl = `${window.location.origin}/?email=${encodeURIComponent(normalized)}`;
    await sendSignInLinkToEmail(auth, normalized, {
      url: continueUrl,
      handleCodeInApp: true,
    });
    window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, normalized);
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('No signed-in user found.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const signOut = useCallback(async () => {
    resolveSeqRef.current += 1;
    clearAuthState();
    setUser(null);
    await firebaseSignOut(auth);
  }, [clearAuthState]);

  const refreshRole = useCallback(async () => {
    const current = auth.currentUser;
    setUser(current);
    return await resolveRole(current, { forceTokenRefresh: true });
  }, [resolveRole]);

  const clearJustLinkedNotice = useCallback(() => {
    setJustLinkedNotice(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authStatus,
        role,
        staffDisplayName,
        isAuthorizedTeam: authStatus === 'authorized' && role !== null,
        isOwner: authStatus === 'authorized' && isOwnerOrAdminRole(role),
        justLinkedNotice,
        clearJustLinkedNotice,
        signInGoogle,
        signInEmail,
        registerEmail,
        sendEmailSignInLink,
        resendVerificationEmail,
        signOut,
        refreshRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
