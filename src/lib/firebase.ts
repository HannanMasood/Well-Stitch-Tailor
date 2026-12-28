import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

export const BOOTSTRAPPED_OWNER_EMAIL = 'www.abaan207@gmail.com';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

function initDb(): Firestore {
  const dbId = firebaseConfig.firestoreDatabaseId;
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      dbId,
    );
  } catch {
    return getFirestore(app, dbId);
  }
}

export const db = initDb();
export const storage = getStorage(app);
export const activeFirebaseProjectId = firebaseConfig.projectId;
export const activeFirestoreDatabaseId = firebaseConfig.firestoreDatabaseId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isQuotaError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('quota exceeded');
}

export function formatReadableError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.toLowerCase().includes('quota exceeded')) {
    return 'Daily Firestore free-tier quota exceeded. Quota resets at midnight Pacific time.';
  }
  try {
    const parsed = JSON.parse(raw) as FirestoreErrorInfo;
    if (parsed.error?.includes('Missing or insufficient permissions')) {
      return `Access denied for ${parsed.operationType} on ${parsed.path || 'record'}. Ensure your account has Owner/Staff permissions and verified email.`;
    }
    if (parsed.error) return parsed.error;
  } catch {
    // not JSON
  }
  if (raw.includes('storage/unauthorized')) {
    return 'Firebase Storage denied upload. Enable Storage & update rules in Firebase Console, or paste a direct image URL.';
  }
  if (raw.includes('storage/retry-limit-exceeded') || raw.includes('timeout')) {
    return 'Upload timed out on weak connection. Please retry when signal improves.';
  }
  if (raw.includes('network-request-failed') || raw.includes('Failed to fetch')) {
    return 'Network unavailable. Check your mobile data or Wi-Fi connection and try again.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not enabled in Firebase Console yet. Use Continue with Google, or enable Email/Password in Firebase Console → Authentication.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Invalid email or password. Please verify your credentials.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account already exists with this email. Sign in with Password, Google, or Email Link instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Choose a stronger password (at least 6 characters).';
  }
  if (raw.includes('auth/expired-action-code') || raw.includes('auth/invalid-action-code')) {
    return 'That sign-in link has expired or was already used. Request a fresh link.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Sign-in popup was closed before completing.';
  }
  return raw;
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Permission error or missing doc still confirms server reachability
    return true;
  }
}

export interface UploadAssetResult {
  url: string;
  originalBytes: number;
  uploadedBytes: number;
  didCompress: boolean;
}

export async function uploadShopAsset(folder: string, file: File): Promise<string> {
  const res = await uploadShopAssetWithMeta(folder, file);
  return res.url;
}

export async function uploadShopAssetWithMeta(folder: string, file: File): Promise<UploadAssetResult> {
  if (!navigator.onLine) {
    throw new Error('You are currently offline. Reconnect to upload photos to Firebase Storage.');
  }
  const { compressImageForUpload } = await import('./media');
  const maxRawBytes = 20 * 1024 * 1024;
  if (file.size > maxRawBytes) {
    throw new Error('Image file must be 20 MB or smaller before compression.');
  }

  const compressed = await compressImageForUpload(file, {
    maxWidth: 1280,
    maxHeight: 1280,
    quality: 0.78,
  });

  if (compressed.file.size > 5 * 1024 * 1024) {
    throw new Error('Compressed image is still larger than 5 MB. Please choose a smaller photo.');
  }

  const safeName = compressed.file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `well-stitch/${folder}/${Date.now()}_${safeName}`);

  const uploadPromise = uploadBytes(storageRef, compressed.file, {
    contentType: compressed.file.type || 'image/jpeg',
  });
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('Upload timeout after 25s on slow connection.')), 25000),
  );

  await Promise.race([uploadPromise, timeoutPromise]);
  const url = await getDownloadURL(storageRef);

  return {
    url,
    originalBytes: compressed.originalBytes,
    uploadedBytes: compressed.compressedBytes,
    didCompress: compressed.didCompress,
  };
}
