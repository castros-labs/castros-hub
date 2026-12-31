// Live data shared by every component that shows it: one listener, however many screens use it.
import { useSyncExternalStore } from 'react';

/** `data` is undefined until the first answer. A failure keeps the last data. */
export type Live<T> = { data: T | undefined; failed: boolean };

export type LiveStore<T> = { subscribe: (listener: () => void) => () => void; get: () => Live<T> };

type Start<T> = (next: (data: T) => void, fail: () => void) => () => void;

/** Long enough to go from one page to another and back without reading again. */
const LINGER_MS = 5 * 60_000;

/** Starts with the first subscriber and stops `lingerMs` after the last one. After a failure, the next one starts it again. */
export function liveStore<T>(start: Start<T>, lingerMs = LINGER_MS): LiveStore<T> {
  let state: Live<T> = { data: undefined, failed: false };
  let stop: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const set = (next: Live<T>) => {
    state = next;
    for (const listener of listeners) listener();
  };
  const end = () => {
    stop?.();
    stop = undefined;
  };

  return {
    get: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      clearTimeout(timer);
      if (state.failed) end();
      stop ??= start(
        (data) => set({ data, failed: false }),
        () => set({ data: state.data, failed: true }),
      );
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && Number.isFinite(lingerMs)) timer = setTimeout(end, lingerMs);
      };
    },
  };
}

/** One store per key, for queries with a parameter. */
export function liveStores<T>(create: (key: string) => LiveStore<T>): (key: string) => LiveStore<T> {
  const stores = new Map<string, LiveStore<T>>();
  return (key) => {
    let store = stores.get(key);
    if (!store) stores.set(key, (store = create(key)));
    return store;
  };
}

export function useLive<T>(store: LiveStore<T>): Live<T> {
  return useSyncExternalStore(store.subscribe, store.get);
}

/** Waits until the data here is as wanted: what the server confirmed can take a moment to arrive. Never longer than `ms`. */
export function arrival<T>(store: LiveStore<T>, isHere: (data: T) => boolean, ms = 3_000): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      const { data } = store.get();
      if (data !== undefined && isHere(data)) end();
    };
    const stop = store.subscribe(check);
    const timer = setTimeout(end, ms);
    function end() {
      clearTimeout(timer);
      stop();
      resolve();
    }
    check();
  });
}
