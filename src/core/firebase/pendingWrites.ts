// Writes not yet acknowledged by the server (RF-HUB-04, RF-HUB-10).
// Every repository wraps its Firestore writes with trackWrite(): the SDK promise resolves on the server ack.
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
