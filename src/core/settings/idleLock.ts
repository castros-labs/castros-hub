// Idle lock minutes (system/settings.idleLockMinutes), cached per device so the lock works
// before Firestore answers, and without loading Firestore on the sign-in screen.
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

export function getIdleLockMinutes(): number {
  return idleMinutes;
}

export function subscribeIdleLockMinutes(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setIdleLockMinutesLocally(minutes: number): void {
  if (minutes === idleMinutes) return;
  idleMinutes = minutes;
  localStorage.setItem(CACHE_KEY, String(minutes));
  for (const listener of listeners) listener();
}
