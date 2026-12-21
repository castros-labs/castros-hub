// Removes every Firestore document cached on this browser (RF-HUB-04, RF-HUB-05).
import { clearIndexedDbPersistence, terminate } from 'firebase/firestore';
import { getDb, isDbStarted } from './app.ts';

const CHANNEL = 'castros-session';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Terminates Firestore, runs between (e.g. signOut), then clears its IndexedDB.
 * Other tabs are told to let go of the database first; the caller reloads the page afterwards.
 */
export async function wipeLocalData(between?: () => Promise<void>): Promise<void> {
  new BroadcastChannel(CHANNEL).postMessage('wipe');
  const db = getDb();
  await terminate(db);
  if (between) await between();
  for (let attempt = 1; ; attempt += 1) {
    try {
      await clearIndexedDbPersistence(db);
      return;
    } catch (error) {
      // failed-precondition while another tab still holds the database.
      if (attempt >= 10) throw error;
      await sleep(300);
    }
  }
}

/** In every tab: when another tab wipes, release the database and reload. */
export function followWipes(): void {
  new BroadcastChannel(CHANNEL).onmessage = (event: MessageEvent) => {
    if (event.data !== 'wipe') return;
    const done = isDbStarted() ? terminate(getDb()) : Promise.resolve();
    void done.finally(() => setTimeout(() => location.reload(), 1_000));
  };
}
