// Follows a whole collection from the copy in this browser and asks the server only for what changed since the last
// time ("Changes only", docs/03-data/firestore-schema.md). What the server sends goes into the same copy, so there is
// one listener for the screen and another one to keep the copy up to date. The app has the same rules
// (castros-finance lib/data/firestore/cached_collection.dart, lib/domain/sync/sync_policy.dart).
//
// It relies on every write setting `updatedAt` and on every physical delete setting `lastDeletionAt` in `main`.
import {
  onSnapshot,
  query,
  Timestamp,
  where,
  type CollectionReference,
  type DocumentReference,
  type QuerySnapshot,
} from 'firebase/firestore';

/** A server timestamp with its full precision. */
type ServerTime = readonly [seconds: number, nanoseconds: number];

/** Up to where the local copy follows the server. No names or amounts. */
type SyncMark = {
  /** Newest `updatedAt` the server confirmed; null while the collection is empty. */
  updatedAt: ServerTime | null;
  /** How many documents the local copy had. */
  documents: number;
  /** `lastDeletionAt` of the last full read. */
  deletion: ServerTime | null;
  /** Time of the last full read on this device. */
  fullAt: number;
};

/** A safety net for writes that forgot `updatedAt` or `lastDeletionAt`. */
const MAX_AGE_MS = 30 * 86_400_000;

/** Every key with this prefix goes away with the local copy (clearLocalData). */
export const SYNC_KEY_PREFIX = 'castros.sync.';

const timeOf = (value: unknown): ServerTime | null =>
  value instanceof Timestamp ? [value.seconds, value.nanoseconds] : null;

const compare = (a: ServerTime, b: ServerTime) => a[0] - b[0] || a[1] - b[1];

const same = (a: ServerTime | null, b: ServerTime | null) => (a && b ? compare(a, b) === 0 : a === b);

const newest = (a: ServerTime | null, b: ServerTime | null) => (a && b ? (compare(a, b) >= 0 ? a : b) : (a ?? b));

function isTime(value: unknown): value is ServerTime | null {
  return value === null || (Array.isArray(value) && value.length === 2 && value.every(Number.isInteger));
}

/** Null for anything that this version did not write: the collection is then read in full. */
function readMark(key: string): SyncMark | null {
  try {
    const mark = JSON.parse(localStorage.getItem(key) ?? 'null') as SyncMark | null;
    const isValid = mark && isTime(mark.updatedAt) && isTime(mark.deletion) && mark.documents >= 0 && mark.fullAt > 0;
    return isValid ? mark : null;
  } catch {
    return null;
  }
}

/** True when only the documents changed after the mark are needed; false for the whole collection. */
function canReadChanges(mark: SyncMark | null, cached: number, deletion: ServerTime | null): mark is SyncMark {
  if (!mark?.updatedAt) return false;
  if (cached < mark.documents) return false; // Part of the local copy is gone.
  if (!same(deletion, mark.deletion)) return false; // Deleted documents never show up as changes.
  const age = Date.now() - mark.fullAt;
  return age >= 0 && age < MAX_AGE_MS;
}

/** Documents of the collection, whenever they change. Returns the function that stops it. */
export function watchCached(
  collection: CollectionReference,
  main: DocumentReference,
  next: (snapshot: QuerySnapshot) => void,
  fail: () => void,
): () => void {
  const key = SYNC_KEY_PREFIX + collection.id;
  let mark = readMark(key);
  let local: QuerySnapshot | undefined;
  /** What the server confirmed; undefined is "not known yet", null is "never". */
  let deletion: ServerTime | null | undefined;
  let asked: ServerTime | null | undefined;
  /** Part of the copy is gone, so its size says nothing until the next full read. */
  let isPartial = false;
  /** The server confirmed that the collection is empty. */
  let isEmpty = false;
  let isFirstAnswer = true;
  let stopServer: (() => void) | undefined;

  const save = (after: SyncMark) => {
    mark = after;
    localStorage.setItem(key, JSON.stringify(after));
  };
  const remember = (change: Partial<SyncMark>) => {
    if (!mark) return;
    const after = { ...mark, ...change };
    if (!same(after.updatedAt, mark.updatedAt) || after.documents !== mark.documents) save(after);
  };
  // An empty copy cannot be shown before the server answers: it would look like a new account.
  const show = () => {
    if (local && (isEmpty || local.size > 0 || mark?.documents === 0)) next(local);
  };

  /** Opens the server listener, and opens it again for everything when something was deleted. */
  const ask = () => {
    if (!local || deletion === undefined || (asked !== undefined && same(asked, deletion))) return;
    const deletedAt = deletion;
    const after = asked === undefined && canReadChanges(mark, local.size, deletedAt) ? mark.updatedAt : null;
    asked = deletedAt;
    isFirstAnswer = true;
    const previous = stopServer;
    stopServer = onSnapshot(
      after ? query(collection, where('updatedAt', '>', new Timestamp(...after))) : collection,
      { includeMetadataChanges: true },
      (snapshot) => {
        // The mark only moves when the server says that nothing is missing.
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const last = snapshot.docs.reduce<ServerTime | null>((time, doc) => newest(time, timeOf(doc.get('updatedAt'))), null);
        // Development only: how many documents each opening reads (RF-HUB-42).
        if (import.meta.env.DEV && isFirstAnswer) {
          console.debug(`sync ${collection.id} ${after ? 'changes' : 'full'} ${snapshot.size}`);
        }
        isFirstAnswer = false;
        if (after) {
          remember({ updatedAt: newest(last, mark?.updatedAt ?? null) });
        } else {
          isEmpty = snapshot.size === 0;
          isPartial = false;
          save({ updatedAt: last, documents: snapshot.size, deletion: deletedAt, fullAt: Date.now() });
          show();
        }
      },
      fail,
    );
    previous?.();
  };

  const stopLocal = onSnapshot(
    collection,
    { source: 'cache', includeMetadataChanges: true },
    (snapshot) => {
      const isFirst = !local;
      local = snapshot;
      if (isFirst) isPartial = snapshot.size < (mark?.documents ?? 0);
      else if (!isPartial) remember({ documents: snapshot.size }); // Fewer than before is a delete.
      show();
      if (isFirst) ask();
    },
    fail,
  );
  const stopMain = onSnapshot(
    main,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
      deletion = timeOf(snapshot.get('lastDeletionAt'));
      ask();
    },
    fail,
  );
  return () => {
    stopLocal();
    stopMain();
    stopServer?.();
  };
}
