// What the files of the module that write share. The rest is in core/firebase/serverWrites.ts.
import { collection, doc, serverTimestamp, Timestamp, type DocumentReference, type Transaction } from 'firebase/firestore/lite';
import type { z } from 'zod';
import { parse } from '../../../core/firebase/documents.ts';
import { getServerDb } from '../../../core/firebase/firestoreLite.ts';
import { differences, stamp, writeAudit } from '../../../core/firebase/serverWrites.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { refuse } from '../../../domain/tech/refusal.ts';

export const main = () => doc(getServerDb(), 'tech', 'main');
export const inTech = (name: string) => collection(main(), name);
export const eventRef = (eventId: string) => doc(getServerDb(), 'bridge', 'main', 'events', eventId);

/** A document that breaks its contract stops everything: what depends on it would be calculated wrong. */
export async function read<T>(t: Transaction, ref: DocumentReference, schema: z.ZodType<T>): Promise<T | undefined> {
  const data = (await t.get(ref)).data();
  return data && readable(schema, data, ref.parent.id);
}

export function readable<T>(schema: z.ZodType<T>, data: Record<string, unknown>, name: string): T {
  const value = parse(schema, data, name);
  if (value === undefined) throw new Error(`document not readable in ${name}`);
  return value;
}

const isPlain = (value: object) => Object.getPrototypeOf(value) === Object.prototype;
const isInstant = (key: string) => key === 'at' || key.endsWith('At');

/** As the apps keep it: an instant is a Timestamp, and what is absent is not there. */
export function stored(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(fields)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, isInstant(key) && typeof value === 'string' ? Timestamp.fromDate(new Date(value)) : inside(value)]),
  );
}

function inside(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(inside);
  return value !== null && typeof value === 'object' && isPlain(value) ? stored(value as Record<string, unknown>) : value;
}

/**
 * `now` with what the owner changed in a form, from `shown` to `after`, and nothing else. Refused when another device
 * changed one of those fields meanwhile, unless it left the same.
 */
export function withEdits<T extends object>(now: T, shown: T, after: T): T {
  const result = { ...now };
  for (const key of new Set([...Object.keys(shown), ...Object.keys(after)]) as Set<keyof T>) {
    const wanted = stable(after[key]);
    if (wanted === stable(shown[key])) continue;
    const found = stable(now[key]);
    if (found !== stable(shown[key]) && found !== wanted) refuse('fieldsChanged');
    result[key] = after[key];
  }
  return result;
}

/** Only what is different. */
export function put<T extends object>(t: Transaction, ref: DocumentReference, schema: z.ZodType<T>, before: T, after: T): void {
  const changes = differences(before, readable(schema, after as Record<string, unknown>, ref.parent.id));
  if (Object.keys(changes).length > 0) t.update(ref, { ...stored(changes), ...stamp() });
}

/** For good, with the ones that only exist because of it. The other devices only ask for changes: this tells them. */
export function deleteForGood(t: Transaction, ref: DocumentReference, summary: string, others: readonly DocumentReference[] = []): void {
  for (const each of [...others, ref]) t.delete(each);
  t.set(main(), { schemaVersion: 1, lastDeletionAt: serverTimestamp(), ...stamp() }, { merge: true });
  writeAudit(t, ref, { action: 'delete', summary });
}
