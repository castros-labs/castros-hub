// When the server last answered about a domain (RF-HUB-42). It listens to the settings document that the domain reads anyway.
import { doc, onSnapshot } from 'firebase/firestore';
import { SYNC_KEY_PREFIX } from './firebase/cachedCollection.ts';
import { getDb } from './firebase/firestore.ts';
import { liveStore, liveStores } from './live.ts';

/** `at` is null while the server answers; otherwise, when it last did. Undefined: never on this device. */
export type Freshness = { at: Date | null | undefined };

export type FreshDomain = 'finance' | 'tech';

/** Kept for the next time without a connection. */
const keyOf = (domain: string) => `${SYNC_KEY_PREFIX}${domain}`;

function lastAnswer(domain: string): Date | undefined {
  const at = Number(localStorage.getItem(keyOf(domain)));
  return at > 0 ? new Date(at) : undefined;
}

export const freshness = liveStores((domain) =>
  liveStore<Freshness>((next, fail) => {
    let isFresh = false;
    return onSnapshot(
      doc(getDb(), domain, 'main'),
      { includeMetadataChanges: true },
      ({ metadata }) => {
        if (!metadata.fromCache || isFresh) localStorage.setItem(keyOf(domain), String(Date.now()));
        isFresh = !metadata.fromCache;
        next({ at: isFresh ? null : lastAnswer(domain) });
      },
      fail,
    );
  }),
);
