import { useState } from 'react';
import { ArrowRight, ShieldCheck, MailCheck, Ban, RefreshCw, LogOut, Link2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatReadableError } from '../lib/firebase';
import { useToast } from '../context/ToastContext';
import { BrandLogo } from './BrandLogo';

const HERO_IMAGE = '/src/assets/images/atelier_login_hero_1798184840355.jpg';

export function AuthScreen() {
  const { signInGoogle, signInEmail, registerEmail, sendEmailSignInLink } = useAuth();
  const { showToast } = useToast();
  const [mode, setMode] = useState<'google' | 'email' | 'link' | 'register'>('google');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [linkSent, setLinkSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleGoogle = async () => {
    setBusy(true);
    try {
      await signInGoogle();
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      showToast('Enter your email address.', 'error');
      return;
    }
    if (mode !== 'link' && !password) {
      showToast('Enter both email and password.', 'error');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'link') {
        await sendEmailSignInLink(email);
        setLinkSent(true);
        showToast('Sign-in link sent! Open it from your email inbox to access the workshop.', 'success');
      } else if (mode === 'register') {
        await registerEmail(email, password, displayName);
        showToast('Account created. Check your inbox to verify your email and activate your staff invite.', 'info');
      } else {
        await signInEmail(email, password);
      }
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#FAF8F4] grid lg:grid-cols-12 overflow-x-clip">
      {/* Left editorial photography panel */}
      <div className="hidden lg:block lg:col-span-6 relative overflow-hidden bg-[#1C1B19]">
        <img
          src={HERO_IMAGE}
          alt="Well Stitch Tailor atelier cutting table in Karachi"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1C1B19]/90 via-[#1C1B19]/30 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 text-[#FAF8F4]">
          <p className="text-xs tracking-widest uppercase text-[#C6A969] mb-3 font-medium">
            Karachi · Bespoke Menswear
          </p>
          <h1 className="font-display text-5xl font-semibold leading-tight mb-4">
            Precision cut for every occasion.
          </h1>
          <p className="text-sm text-[#E7E0D3] max-w-md leading-relaxed">
            Atelier ledger for fabric intake, versioned Shalwar Kameez measurements, cutting slips, stitching progress, and shop profitability in PKR.
          </p>
        </div>
      </div>

      {/* Right authentication panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12 pt-safe pb-keyboard-safe">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-3.5 mb-8">
            <BrandLogo hd className="w-16 h-16" alt="Well Stitch Tailor logo" />
            <div>
              <div className="font-display text-2xl font-semibold tracking-tight text-[#1C1B19] leading-none">
                Well Stitch Tailor
              </div>
              <div className="text-xs text-[#6B655B] mt-1">
                Atelier Management · Karachi
              </div>
            </div>
          </div>

          <h2 className="font-display text-3xl font-semibold text-[#1C1B19] mb-2">
            Sign in to the workshop
          </h2>
          <p className="text-sm text-[#6B655B] mb-7">
            Sign in with the email address added by the Shop Owner. Access activates automatically — no UID required.
          </p>

          {/* Segmented mode tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-[#F2EDE4] rounded-md mb-6">
            {[
              { id: 'google', label: 'Google' },
              { id: 'email', label: 'Password' },
              { id: 'link', label: 'Email Link' },
              { id: 'register', label: 'Register' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id as typeof mode);
                  setLinkSent(false);
                }}
                className={`min-h-[36px] py-2 px-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  mode === tab.id
                    ? 'bg-white text-[#1C1B19] shadow-xs'
                    : 'text-[#6B655B] hover:text-[#1C1B19]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {mode === 'google' ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="w-full min-h-[48px] flex items-center justify-center gap-3 px-5 py-3 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#FAF8F4"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                  />
                </svg>
                {busy ? 'Signing in...' : 'Continue with Google'}
              </button>
              <p className="text-xs text-[#6B655B] leading-relaxed">
                Fastest option. Google accounts are automatically verified so invited staff link instantly on first sign-in.
              </p>
            </div>
          ) : mode === 'link' && linkSent ? (
            <div className="p-5 bg-white border border-[#E7E0D3] rounded-lg space-y-3">
              <div className="flex items-center gap-2 text-[#2E5A44] font-medium text-sm">
                <MailCheck className="w-4 h-4 shrink-0" />
                <span>Check your inbox</span>
              </div>
              <p className="text-xs text-[#6B655B] leading-relaxed">
                We sent a one-time sign-in link to <span className="font-medium text-[#1C1B19]">{email.trim().toLowerCase()}</span>. Open it on this device to verify your email and activate access automatically.
              </p>
              <button
                type="button"
                onClick={() => setLinkSent(false)}
                className="min-h-[40px] px-3.5 text-xs font-medium border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
              >
                Use a different email
              </button>
            </div>
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-[#6B655B] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Ustad Rasheed"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E7E0D3] rounded-md text-[#1C1B19] focus:border-[#9A7B3E] focus:outline-none"
                    required
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#6B655B] mb-1.5">Email Address</label>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@wellstitch.pk"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E7E0D3] rounded-md text-[#1C1B19] focus:border-[#9A7B3E] focus:outline-none"
                  required
                />
              </div>
              {mode !== 'link' && (
                <div>
                  <label className="block text-xs font-medium text-[#6B655B] mb-1.5">Password</label>
                  <input
                    type="password"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E7E0D3] rounded-md text-[#1C1B19] focus:border-[#9A7B3E] focus:outline-none"
                    required
                    minLength={6}
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 px-5 py-3 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors disabled:opacity-60"
              >
                {mode === 'link' && <Link2 className="w-4 h-4 text-[#C6A969]" />}
                <span>
                  {busy
                    ? 'Please wait...'
                    : mode === 'link'
                    ? 'Send Sign-In Link'
                    : mode === 'register'
                    ? 'Create Staff Account'
                    : 'Sign In'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-xs text-[#6B655B] leading-relaxed">
                {mode === 'link'
                  ? 'Requires Email link (passwordless sign-in) enabled in Firebase Console → Authentication → Sign-in method.'
                  : 'New email/password accounts receive a verification email before linking to an invited role.'}
              </p>
            </form>
          )}

          <div className="mt-8 pt-6 border-t border-[#E7E0D3] flex items-start gap-2.5 text-xs text-[#6B655B]">
            <ShieldCheck className="w-4 h-4 text-[#785D2A] shrink-0 mt-0.5" />
            <span>
              Protected by Firebase Authentication and Cloud Firestore email-verified invite rules (Owner / Admin, Cutting Master &amp; Staff).
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function UnauthorizedScreen() {
  const { user, authStatus, signOut, refreshRole, resendVerificationEmail } = useAuth();
  const { showToast } = useToast();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);

  const normalizedEmail = (user?.email || '').trim().toLowerCase();
  const isVerificationNeeded = authStatus === 'needs_verification';
  const isDisabled = authStatus === 'disabled';

  const handleRecheck = async () => {
    setChecking(true);
    try {
      const next = await refreshRole();
      if (next === 'authorized') {
        showToast('Access verified! Opening workshop...', 'success');
      } else if (next === 'needs_verification') {
        showToast('Email is not verified yet. Open the verification link in your inbox first.', 'info');
      } else if (next === 'disabled') {
        showToast('This account is currently disabled by the Shop Owner.', 'error');
      } else {
        showToast('Access not approved yet — ask the Owner to add your email.', 'error');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await resendVerificationEmail();
      showToast('Verification email sent. Check your inbox and spam folder.', 'success');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setResending(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    }
  };

  return (
    <div className="min-h-dvh bg-[#FAF8F4] flex items-center justify-center p-6 pt-safe pb-keyboard-safe overflow-x-clip">
      <div className="max-w-lg w-full bg-white border border-[#E7E0D3] rounded-lg p-7 sm:p-8 shadow-xs">
        <div className="flex items-center gap-3.5 mb-6">
          <BrandLogo className="w-12 h-12" alt="Well Stitch Tailor logo" />
          <span className="font-display text-2xl font-semibold text-[#1C1B19]">Well Stitch Tailor</span>
        </div>

        {isVerificationNeeded ? (
          <>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#785D2A] bg-[#F2EDE4] px-3 py-1 rounded mb-3">
              <MailCheck className="w-3.5 h-3.5" />
              Email Verification Required
            </div>
            <h2 className="font-display text-3xl font-semibold text-[#1C1B19] mb-2">
              Verify your email to continue
            </h2>
            <p className="text-sm text-[#6B655B] leading-relaxed mb-6">
              We sent a verification link to <span className="font-medium text-[#1C1B19]">{normalizedEmail}</span>. Once verified, your staff role will link automatically without needing any UID.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRecheck}
                disabled={checking}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
                {checking ? 'Checking...' : "I've Verified — Refresh"}
              </button>
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="min-h-[44px] px-4 py-2 border border-[#E7E0D3] text-[#1C1B19] text-sm font-medium rounded-md hover:bg-[#F2EDE4] transition-colors disabled:opacity-60"
              >
                {resending ? 'Sending...' : 'Resend Email'}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-sm text-[#6B655B] hover:text-[#1C1B19]"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </>
        ) : isDisabled ? (
          <>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#943232] bg-[#FAF0F0] px-3 py-1 rounded mb-3">
              <Ban className="w-3.5 h-3.5" />
              Account Disabled
            </div>
            <h2 className="font-display text-3xl font-semibold text-[#1C1B19] mb-2">
              Your staff access is paused
            </h2>
            <p className="text-sm text-[#6B655B] leading-relaxed mb-6">
              The account <span className="font-medium text-[#1C1B19]">{normalizedEmail}</span> has been disabled by the Shop Owner. Contact the Owner in Settings to restore your access.
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </>
        ) : (
          <>
            <h2 className="font-display text-3xl font-semibold text-[#1C1B19] mb-2">
              Access not approved yet
            </h2>
            <p className="text-sm text-[#6B655B] leading-relaxed mb-5">
              Ask the Owner to add your email <span className="font-medium text-[#1C1B19]">{normalizedEmail}</span> in Settings → Staff Access. As soon as your email is invited, sign in again and your account will activate automatically.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleRecheck}
                disabled={checking}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
                {checking ? 'Checking...' : 'Check Access Again'}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 border border-[#E7E0D3] text-[#1C1B19] text-sm font-medium rounded-md hover:bg-[#F2EDE4] transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
