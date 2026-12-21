// Owner settings shared by every device: system/settings (firestore-schema.md).
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getDb } from '../firebase/firestore.ts';
import { trackWrite } from '../firebase/pendingWrites.ts';
import { clampIdleMinutes, setIdleLockMinutesLocally } from './idleLock.ts';

const settingsRef = () => doc(getDb(), 'system', 'settings');

/** Follows system/settings. Start it only once the owner is signed in. */
export function watchSettings(): () => void {
  return onSnapshot(
    settingsRef(),
    (snap) => setIdleLockMinutesLocally(clampIdleMinutes(snap.get('idleLockMinutes') as unknown)),
    () => undefined,
  );
}

export function saveIdleLockMinutes(minutes: number): void {
  const value = clampIdleMinutes(minutes);
  setIdleLockMinutesLocally(value);
  void trackWrite(setDoc(settingsRef(), { idleLockMinutes: value }, { merge: true }));
}
