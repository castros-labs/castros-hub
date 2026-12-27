// Firestore documents → contract types. One that breaks its contract is counted, never hidden.
import type { z } from 'zod';
import type { Entry } from '../../domain/shared/entry.ts';

export type Doc<T> = Entry<T>;

export type Docs<T> = {
  list: readonly Doc<T>[];
  find: (id: string | undefined) => T | undefined;
  /** Documents that could not be read. */
  invalid: number;
};

/** What this needs of a snapshot, with or without the local copy (firestoreLite.ts). */
type Snapshot = { id: string; ref: { parent: { id: string } }; data: () => Record<string, unknown> };

const isTimestamp = (value: object): value is { toDate: () => Date } =>
  'toDate' in value && typeof value.toDate === 'function';

/** Fields every document has that are not part of the contracts. */
const REPOSITORY_FIELDS = new Set(['createdAt', 'updatedAt']);

function plain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(plain);
  if (value !== null && typeof value === 'object') {
    if (isTimestamp(value)) return value.toDate().toISOString();
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)]));
  }
  return value;
}

export function parse<T>(schema: z.ZodType<T>, data: Record<string, unknown>, collection: string): T | undefined {
  const fields = Object.entries(data).filter(([key]) => !REPOSITORY_FIELDS.has(key));
  const result = schema.safeParse(plain(Object.fromEntries(fields)));
  // The field only: values are personal data.
  if (!result.success) console.warn(`invalid document in ${collection} at ${result.error.issues[0]?.path.join('.')}`);
  return result.data;
}

const instantOf = (value: unknown) =>
  typeof value === 'object' && value !== null && isTimestamp(value) ? value.toDate().toISOString() : undefined;

export function docsOf<T>(
  snapshots: readonly Snapshot[],
  schema: z.ZodType<T>,
  { compare, keep }: { compare?: (a: Doc<T>, b: Doc<T>) => number; keep?: (value: T) => boolean } = {},
): Docs<T> {
  const list: Doc<T>[] = [];
  let invalid = 0;
  for (const snapshot of snapshots) {
    const data = snapshot.data();
    const value = parse(schema, data, snapshot.ref.parent.id);
    if (value === undefined) invalid += 1;
    else if (!keep || keep(value)) list.push({ id: snapshot.id, value, createdAt: instantOf(data.createdAt) });
  }
  if (compare) list.sort(compare);
  const byId = new Map(list.map(({ id, value }) => [id, value]));
  return { list, invalid, find: (id) => (id === undefined ? undefined : byId.get(id)) };
}
