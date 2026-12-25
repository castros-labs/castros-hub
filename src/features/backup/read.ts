// Every document of the owner, from the server and never from the copy of the browser (RF-HUB-33).
import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type CollectionReference,
  type QueryDocumentSnapshot,
} from 'firebase/firestore/lite';
import { getServerDb } from '../../core/firebase/firestoreLite.ts';
import { lisbonDate } from '../../core/i18n/format.ts';
import { BY_MONTH, COLLECTIONS, DOCUMENTS, WATCHED } from '../../domain/backup/collections.ts';
import type { BackupDocument } from '../../domain/backup/file.ts';
import { encodeMap } from '../../domain/backup/values.ts';
import { addMonths, monthOf } from '../../domain/shared/dates.ts';

const PAGE = 500;
const MAX_ATTEMPTS = 3;
/** Collections read at the same time. */
const PARALLEL = 6;

/** Something was recorded during each of the attempts. */
export class ChangedWhileReading extends Error {}

type OnRead = (documents: number) => void;

async function readCollection(ref: CollectionReference, onRead: OnRead): Promise<BackupDocument[]> {
  const found: BackupDocument[] = [];
  let last: QueryDocumentSnapshot | undefined;
  for (;;) {
    const page = await getDocs(query(ref, orderBy(documentId()), ...(last ? [startAfter(last)] : []), limit(PAGE)));
    for (const document of page.docs) found.push({ path: document.ref.path, data: encodeMap(document.data()) });
    onRead(page.size);
    last = page.docs.at(-1);
    if (page.size < PAGE) return found;
  }
}

async function readDocument(path: string, onRead: OnRead): Promise<BackupDocument[]> {
  const snapshot = await getDoc(doc(getServerDb(), path));
  if (!snapshot.exists()) return [];
  onRead(1);
  return [{ path, data: encodeMap(snapshot.data()) }];
}

/** Runs the tasks a few at a time, and gives the results in the same order. */
async function inParallel<T>(tasks: readonly (() => Promise<T>)[]): Promise<T[]> {
  const results: T[] = [];
  let next = 0;
  const work = async () => {
    for (let index = next++; index < tasks.length; index = next++) results[index] = await (tasks[index] as () => Promise<T>)();
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
  return results;
}

const readDocuments = async (paths: readonly string[], onRead: OnRead): Promise<BackupDocument[]> =>
  (await inParallel(paths.map((path) => () => readDocument(path, onRead)))).flat();

function monthDocuments(): string[] {
  const last = monthOf(lisbonDate());
  const paths: string[] = [];
  for (let month: string = BY_MONTH.first; month <= last; month = addMonths(month, 1)) paths.push(`${BY_MONTH.collection}/${month}`);
  return paths;
}

const readCollections = async (paths: readonly string[], onRead: OnRead): Promise<BackupDocument[]> =>
  (await inParallel(paths.map((path) => () => readCollection(collection(getServerDb(), path), onRead)))).flat();

async function readOnce(onRead: OnRead): Promise<BackupDocument[] | null> {
  const watched = await readCollections(WATCHED, onRead);
  const documents = await readDocuments([...DOCUMENTS, ...monthDocuments()], onRead);

  const others = COLLECTIONS.filter((path) => path !== BY_MONTH.collection && !(WATCHED as readonly string[]).includes(path));
  const top = await readCollections(others.filter((path) => !path.includes('*')), onRead);
  const nested = others.flatMap((path) => {
    const [parents = '', child] = path.split('/*/');
    if (!child) return [];
    return top.filter((parent) => parent.path.slice(0, parent.path.lastIndexOf('/')) === parents).map((parent) => `${parent.path}/${child}`);
  });
  const inside = await readCollections(nested, onRead);

  // Balances and totals that changed since the start would not match the transactions.
  const again = await readCollections(WATCHED, () => undefined);
  if (JSON.stringify(again) !== JSON.stringify(watched)) return null;
  // The documents that hold others go first.
  return [...documents, ...watched, ...top, ...inside];
}

/** `onProgress` gets the documents read so far; it goes back to 0 when it has to start again. */
export async function readEverything(onProgress: (documents: number) => void): Promise<BackupDocument[]> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let count = 0;
    // After a failure, the reads that were on their way still answer.
    let isOver = false;
    onProgress(count);
    const found = await readOnce((documents) => {
      if (!isOver) onProgress((count += documents));
    }).finally(() => (isOver = true));
    if (found) return found;
  }
  throw new ChangedWhileReading();
}
