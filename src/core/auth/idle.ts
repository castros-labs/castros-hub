// Idle tracking for the lock screen (RF-HUB-03). Activity is stored per browser, so every tab shares it,
// and the check uses wall-clock time, so a tab in the background still locks on time.
const ACTIVITY_KEY = 'castros.lastActivityAt';
const WRITE_EVERY_MS = 5_000;
const CHECK_EVERY_MS = 10_000;
const ACTIVITY_EVENTS = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart', 'focus'] as const;

export function touchActivity(now = Date.now()): void {
  localStorage.setItem(ACTIVITY_KEY, String(now));
}

export function lastActivityAt(): number | null {
  const value = Number(localStorage.getItem(ACTIVITY_KEY));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function isIdle(limitMs: number, now = Date.now()): boolean {
  const last = lastActivityAt();
  return last !== null && now - last >= limitMs;
}

export function clearActivity(): void {
  localStorage.removeItem(ACTIVITY_KEY);
}

/** Calls onIdle once the shared last activity is older than limitMs(). Returns the cleanup. */
export function watchIdle(limitMs: () => number, onIdle: () => void): () => void {
  let lastWrite = 0;
  const check = (): boolean => {
    if (!isIdle(limitMs())) return false;
    onIdle();
    return true;
  };
  // Returning to the tab fires "focus": check first, so it cannot count as activity after a long absence.
  const onActivity = () => {
    if (check()) return;
    const now = Date.now();
    if (now - lastWrite >= WRITE_EVERY_MS) {
      lastWrite = now;
      touchActivity(now);
    }
  };
  const onVisibility = () => void check();

  touchActivity();
  for (const type of ACTIVITY_EVENTS) window.addEventListener(type, onActivity, { capture: true, passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  const timer = window.setInterval(check, CHECK_EVERY_MS);
  return () => {
    for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, onActivity, { capture: true });
    document.removeEventListener('visibilitychange', onVisibility);
    window.clearInterval(timer);
  };
}
