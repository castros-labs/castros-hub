// Owner settings shared by every device: system/settings (firestore-schema.md).
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { getDb } from '../firebase/app.ts';
import { trackWrite } from '../firebase/pendingWrites.ts';

export const IDLE_LOCK_DEFAULT = 30;
export const IDLE_LOCK_MIN = 5;
export const IDLE_LOCK_MAX = 120;

const CACHE_KEY = 'castros.idleLockMinutes';

export function clampIdleMinutes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return IDLE_LOCK_DEFAULT;
  return Math.min(IDLE_LOCK_MAX, Math.max(IDLE_LOCK_MIN, value));
}

let idleMinutes = clampIdleMinutes(Number(localStorage.getItem(CACHE_KEY) ?? IDLE_LOCK_DEFAULT));
const listeners = new Set<() => void>();

/** Last known idle lock (minutes), cached per device so the lock works before Firestore answers. */
export function getIdleLockMinutes(): number {
  return idleMinutes;
}

export function subscribeIdleLockMinutes(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setLocal(minutes: number): void {
  if (minutes === idleMinutes) return;
  idleMinutes = minutes;
  localStorage.setItem(CACHE_KEY, String(minutes));
  for (const listener of listeners) listener();
}

const settingsRef = () => doc(getDb(), 'system', 'settings');

/** Starts listening to system/settings. Call only once the owner is signed in. */
export function watchSettings(): () => void {
  return onSnapshot(
    settingsRef(),
    (snap) => setLocal(clampIdleMinutes(snap.get('idleLockMinutes') as unknown)),
    () => undefined,
  );
}

export function saveIdleLockMinutes(minutes: number): void {
  const value = clampIdleMinutes(minutes);
  setLocal(value);
  void trackWrite(setDoc(settingsRef(), { idleLockMinutes: value }, { merge: true }));
}

export function clearSettingsCache(): void {
  localStorage.removeItem(CACHE_KEY);
}
