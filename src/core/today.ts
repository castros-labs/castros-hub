import { useSyncExternalStore } from 'react';
import { lisbonDate } from './i18n/format.ts';

function subscribe(listener: () => void): () => void {
  const timer = setInterval(listener, 60_000);
  document.addEventListener('visibilitychange', listener);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', listener);
  };
}

/** Today in Lisbon, "YYYY-MM-DD". Follows midnight while the page stays open. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, lisbonDate);
}
