import { getApp, getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseAppletConfig from '../firebase-applet-config.json';

const readEnv = (key: string): string => {
  const val = (import.meta.env as Record<string, unknown>)[key];
  return typeof val === 'string' ? val.trim() : '';
};

const envApiKey = readEnv('VITE_FIREBASE_API_KEY');
const envAuthDomain = readEnv('VITE_FIREBASE_AUTH_DOMAIN');
const envProjectId = readEnv('VITE_FIREBASE_PROJECT_ID');
const envStorageBucket = readEnv('VITE_FIREBASE_STORAGE_BUCKET');
const envMessagingSenderId = readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID');
const envAppId = readEnv('VITE_FIREBASE_APP_ID');
const envMeasurementId = readEnv('VITE_FIREBASE_MEASUREMENT_ID');
const envDatabaseId = readEnv('VITE_FIREBASE_DATABASE_ID');

const hasAnyCustomEnv = Boolean(envApiKey || envAuthDomain || envProjectId || envAppId);
const hasCustomEnvConfig = Boolean(envApiKey && envAuthDomain && envProjectId && envAppId);

if (hasAnyCustomEnv && !hasCustomEnvConfig) {
  console.warn(
    '[Firebase Config] Partial VITE_FIREBASE_* environment variables detected. Provide all 4 of VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_APP_ID to override firebase-applet-config.json.'
  );
}

const resolvedFirebaseConfig: FirebaseOptions = hasCustomEnvConfig
  ? {
      apiKey: envApiKey,
      authDomain: envAuthDomain,
      projectId: envProjectId,
      storageBucket: envStorageBucket || `${envProjectId}.firebasestorage.app`,
      messagingSenderId: envMessagingSenderId,
      appId: envAppId,
      ...(envMeasurementId ? { measurementId: envMeasurementId } : {}),
    }
  : {
      apiKey: firebaseAppletConfig.apiKey,
      authDomain: firebaseAppletConfig.authDomain,
      projectId: firebaseAppletConfig.projectId,
      storageBucket: firebaseAppletConfig.storageBucket,
      messagingSenderId: firebaseAppletConfig.messagingSenderId,
      appId: firebaseAppletConfig.appId,
      ...(firebaseAppletConfig.measurementId ? { measurementId: firebaseAppletConfig.measurementId } : {}),
    };

const resolvedFirestoreDbId = hasCustomEnvConfig
  ? envDatabaseId
  : firebaseAppletConfig.firestoreDatabaseId;

export const FIREBASE_CONFIG_SOURCE: 'env' | 'applet-config' = hasCustomEnvConfig
  ? 'env'
  : 'applet-config';
export const FIREBASE_PROJECT_ID = resolvedFirebaseConfig.projectId || '';
export const FIREBASE_AUTH_DOMAIN = resolvedFirebaseConfig.authDomain || '';
export const FIRESTORE_DATABASE_ID = resolvedFirestoreDbId || '(default)';
export const FIREBASE_STORAGE_BUCKET = resolvedFirebaseConfig.storageBucket || '';

export const app = getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig);
export const db = resolvedFirestoreDbId
  ? getFirestore(app, resolvedFirestoreDbId)
  : getFirestore(app);
export const auth = getAuth(app);
auth.useDeviceLanguage();
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback cleanly if browser storage is restricted in private/iframe context
});

export const storage = getStorage(app);
storage.maxUploadRetryTime = 15000;
storage.maxOperationRetryTime = 15000;
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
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
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface FirebaseAuthRoleClaims {
  uid: string | null;
  email: string | null;
  emailVerified: boolean;
  isCustomClaimAdmin: boolean;
  role: 'admin' | 'student' | null;
}

export async function getFirebaseAuthRoleClaims(forceRefresh = false): Promise<FirebaseAuthRoleClaims> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return {
      uid: null,
      email: null,
      emailVerified: false,
      isCustomClaimAdmin: false,
      role: null,
    };
  }
  const tokenResult = await currentUser.getIdTokenResult(forceRefresh);
  const rawRole = typeof tokenResult.claims.role === 'string' ? tokenResult.claims.role.toLowerCase() : null;
  const isCustomClaimAdmin = Boolean(
    currentUser.emailVerified && (tokenResult.claims.admin === true || rawRole === 'admin')
  );
  return {
    uid: currentUser.uid,
    email: currentUser.email,
    emailVerified: currentUser.emailVerified,
    isCustomClaimAdmin,
    role: isCustomClaimAdmin ? 'admin' : 'student',
  };
}

let connectionTested = false;

export async function testConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Missing document or permission response still confirms live server reachability
    return true;
  }
}

void testConnection();
