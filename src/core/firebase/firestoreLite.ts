// Firestore without a local copy, for long changes that must read from the server.
// getDocsFromServer() is not enough: when a commit takes documents out of a query, the persistent cache still has
// them in it and checks them one by one with the server before it answers, which can take minutes.
import { connectFirestoreEmulator, getFirestore, setLogLevel, type Firestore } from 'firebase/firestore/lite';
import { EMULATOR_HOST, firebaseApp, usingEmulators } from './app.ts';

let db: Firestore | undefined;

export function getServerDb(): Firestore {
  if (!db) {
    // A refused write is a warning with the whole request in it: names, phones and unlock codes (RF-TECH-61).
    setLogLevel('error');
    db = getFirestore(firebaseApp);
    if (usingEmulators) connectFirestoreEmulator(db, EMULATOR_HOST, 8080);
  }
  return db;
}
