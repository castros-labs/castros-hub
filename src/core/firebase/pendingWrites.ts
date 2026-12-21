// Writes not yet acknowledged by the server (RF-HUB-04, RF-HUB-10).
// Every repository wraps its Firestore writes with trackWrite(): the SDK promise resolves on the server ack.
import { waitForPendingWrites, type Firestore } from 'firebase/firestore';

let pending = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function trackWrite<T>(write: Promise<T>): Promise<T> {
  pending += 1;
  emit();
  void write
    .catch(() => undefined)
    .finally(() => {
      pending -= 1;
      emit();
    });
  return write;
}

export function getPendingWrites(): number {
  return pending;
}

export function subscribePendingWrites(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Writes still waiting for the server, including ones queued by an earlier session in the persistent cache,
 * which trackWrite() never saw. At least 1 when the SDK reports unsynced writes.
 */
export async function countUnsyncedWrites(db: Firestore, timeoutMs = 400): Promise<number> {
  const synced = await Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
  ]).catch(() => true);
  return synced ? pending : Math.max(pending, 1);
}
