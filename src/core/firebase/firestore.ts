// Firestore, with the persistent multi-tab cache (RF-HUB-09).
// Only the signed-in app imports this module, statically or with import(): it is a chunk of its own.
import {
  clearIndexedDbPersistence,
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  waitForPendingWrites,
  type Firestore,
} from 'firebase/firestore';
import { EMULATOR_HOST, firebaseApp, usingEmulators } from './app.ts';
import { SYNC_KEY_PREFIX } from './cachedCollection.ts';
import { getPendingWrites } from './pendingWrites.ts';

let db: Firestore | undefined;

export function getDb(): Firestore {
  if (!db) {
    db = initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
    if (usingEmulators) connectFirestoreEmulator(db, EMULATOR_HOST, 8080);
  }
  return db;
}

/**
 * Writes still waiting for the server, including ones queued by an earlier session in the persistent cache,
 * which trackWrite() never saw. At least 1 when the SDK reports unsynced writes.
 */
export async function countUnsyncedWrites(timeoutMs = 400): Promise<number> {
  const pending = getPendingWrites();
  const synced = await Promise.race([
    waitForPendingWrites(getDb()).then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
  ]).catch(() => true);
  return synced ? pending : Math.max(pending, 1);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Removes every Firestore document cached on this browser (RF-HUB-04, RF-HUB-05):
 * terminates Firestore, runs between (e.g. signOut), then clears its IndexedDB.
 */
export async function clearLocalData(between?: () => Promise<void>): Promise<void> {
  const instance = getDb();
  await terminate(instance);
  if (between) await between();
  for (let attempt = 1; ; attempt += 1) {
    try {
      await clearIndexedDbPersistence(instance);
      // The multi-tab manager also keeps small markers in localStorage (mutation state, with the uid).
      // The sync marks say what the copy had, so they go with it.
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('firestore_') || key.startsWith(SYNC_KEY_PREFIX)) localStorage.removeItem(key);
      }
      return;
    } catch (error) {
      // failed-precondition while another tab still holds the database.
      if (attempt >= 10) throw error;
      await sleep(300);
    }
  }
}

/** Lets go of the database so another tab can clear it. */
export async function releaseDb(): Promise<void> {
  if (db) await terminate(db);
}
