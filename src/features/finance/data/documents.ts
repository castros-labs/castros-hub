// Firestore documents → contract types. One that breaks its contract is counted, never hidden.
import { Timestamp, type QueryDocumentSnapshot } from 'firebase/firestore';
import type { z } from 'zod';

export type Doc<T> = { id: string; value: T };

export type Docs<T> = {
  list: readonly Doc<T>[];
  find: (id: string | undefined) => T | undefined;
  /** Documents that could not be read. */
  invalid: number;
};

/** Fields every document has that are not part of the contracts. */
const REPOSITORY_FIELDS = new Set(['createdAt', 'updatedAt']);

function plain(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(plain);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)]));
  }
  return value;
}

export function parse<T>(schema: z.ZodType<T>, data: Record<string, unknown>, collection: string): T | undefined {
  const fields = Object.entries(data).filter(([key]) => !REPOSITORY_FIELDS.has(key));
  const result = schema.safeParse(plain(Object.fromEntries(fields)));
  // The field only: values are personal data.
  if (!result.success) console.warn(`finance: invalid document in ${collection} at ${result.error.issues[0]?.path.join('.')}`);
  return result.data;
}

export function docsOf<T>(
  snapshots: readonly QueryDocumentSnapshot[],
  schema: z.ZodType<T>,
  { compare, keep }: { compare?: (a: Doc<T>, b: Doc<T>) => number; keep?: (value: T) => boolean } = {},
): Docs<T> {
  const list: Doc<T>[] = [];
  let invalid = 0;
  for (const snapshot of snapshots) {
    const value = parse(schema, snapshot.data(), snapshot.ref.parent.id);
    if (value === undefined) invalid += 1;
    else if (!keep || keep(value)) list.push({ id: snapshot.id, value });
  }
  if (compare) list.sort(compare);
  const byId = new Map(list.map(({ id, value }) => [id, value]));
  return { list, invalid, find: (id) => (id === undefined ? undefined : byId.get(id)) };
}
