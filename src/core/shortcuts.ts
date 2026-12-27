import { useEffect, useEffectEvent } from 'react';

/** How long "G" waits for the second key. */
const SECOND_KEY_MS = 1_500;

function focusSearch(): boolean {
  const search = document.querySelector<HTMLInputElement>('main input[type="search"]');
  search?.focus();
  return search !== null;
}

type Shortcuts = {
  /** By key, in lower case. */
  keys?: Record<string, () => void>;
  /** After "G". */
  go: Record<string, () => void>;
  /** Opens the page with the search, for "/" on a page without one. */
  openSearch: () => Promise<void>;
};

/** Keys of a module. Not while the owner is typing, or something is open over the page. */
export function useShortcuts({ keys, go, openSearch }: Shortcuts): void {
  const run = useEffectEvent((event: KeyboardEvent, isSecond: boolean) => {
    const key = event.key.toLowerCase();
    if (key === '/') {
      event.preventDefault();
      if (!focusSearch()) void openSearch().then(() => requestAnimationFrame(focusSearch));
      return;
    }
    const action = isSecond ? (go[key] ?? keys?.[key]) : keys?.[key];
    if (!action) return;
    event.preventDefault();
    action();
  });
  useEffect(() => {
    let goUntil = 0;
    const pressed = (event: KeyboardEvent) => {
      const { target, key, timeStamp } = event;
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"]')) return;
      const isSecond = timeStamp < goUntil;
      // Shift alone comes before "/" in a Portuguese keyboard.
      if (key !== 'Shift') goUntil = 0;
      if (key.toLowerCase() === 'g') goUntil = timeStamp + SECOND_KEY_MS;
      else run(event, isSecond);
    };
    document.addEventListener('keydown', pressed);
    return () => document.removeEventListener('keydown', pressed);
  }, []);
}
