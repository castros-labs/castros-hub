// Firestore of the public project. Memory cache only: names and contacts of visitors never stay in this browser,
// so there is nothing to wipe at sign-out. Imported only by the Site module (chunk of its own).
import { connectFirestoreEmulator, initializeFirestore, memoryLocalCache, type Firestore } from 'firebase/firestore';
import { EMULATOR_HOST, usingEmulators } from './app.ts';
import { publicApp } from './publicApp.ts';

let db: Firestore | undefined;

export function getPublicDb(): Firestore {
  if (!publicApp) throw new Error('The public project is not configured (VITE_PUBLIC_FIREBASE_*)');
  if (!db) {
    db = initializeFirestore(publicApp, { localCache: memoryLocalCache() });
    if (usingEmulators) connectFirestoreEmulator(db, EMULATOR_HOST, 8180);
  }
  return db;
}
