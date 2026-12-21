import { CloudOff, RefreshCw } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { cn } from '../components/cn.ts';
import { getPendingWrites, subscribePendingWrites } from '../core/firebase/pendingWrites.ts';

function subscribeOnline(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

const plural = (n: number) => (n === 1 ? '1 por sincronizar' : `${n} por sincronizar`);

/**
 * Online / offline and what is still waiting to sync (RF-HUB-10). Whenever something is pending, the text
 * is always visible. The upload queue (R1) adds its count here.
 */
export function SyncIndicator() {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine);
  const pending = useSyncExternalStore(subscribePendingWrites, getPendingWrites);

  if (online && pending === 0) {
    return (
      <span role="status" className="text-muted-foreground flex items-center gap-1.5 text-xs" title="Sincronizado">
        <span aria-hidden className="size-2 rounded-full bg-emerald-500" />
        <span className="sr-only sm:not-sr-only">Sincronizado</span>
      </span>
    );
  }
  const label = online ? plural(pending) : pending > 0 ? `Offline · ${plural(pending)}` : 'Offline';
  const Icon = online ? RefreshCw : CloudOff;
  return (
    <span
      role="status"
      className={cn(
        'flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium',
        online
          ? 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-100'
          : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100',
      )}
    >
      <Icon aria-hidden className={cn('size-3.5', online && 'animate-spin [animation-duration:2s]')} />
      {label}
    </span>
  );
}
