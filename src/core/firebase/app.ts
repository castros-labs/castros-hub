// Firebase bootstrap. Firestore is created lazily, only after the owner claim is checked (RF-HUB-01).
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

const env = import.meta.env;

/** Emulator Suite (project `demo-castros`): forced by VITE_USE_EMULATORS, or a dev build without a Firebase config. */
export const usingEmulators = env.VITE_USE_EMULATORS === 'true' || (env.DEV && !env.VITE_FIREBASE_API_KEY);

const EMULATOR_HOST = '127.0.0.1';

function options(): FirebaseOptions {
  if (usingEmulators) {
    return { apiKey: 'demo-api-key', authDomain: 'demo-castros.firebaseapp.com', projectId: 'demo-castros', appId: 'demo-castros' };
  }
  const config: FirebaseOptions = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  };
  if (!config.apiKey || !config.projectId || !config.appId) {
    throw new Error('Firebase config missing: set the VITE_FIREBASE_* variables (see .env.example)');
  }
  return config;
}

export const firebaseApp = initializeApp(options());

export const auth = getAuth(firebaseApp);
auth.languageCode = 'pt';
if (usingEmulators) connectAuthEmulator(auth, `http://${EMULATOR_HOST}:9099`, { disableWarnings: true });

let db: Firestore | undefined;

/** The Firestore instance, with the persistent multi-tab cache (RF-HUB-09). */
export function getDb(): Firestore {
  if (!db) {
    db = initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
    if (usingEmulators) connectFirestoreEmulator(db, EMULATOR_HOST, 8080);
  }
  return db;
}

export function isDbStarted(): boolean {
  return db !== undefined;
}
