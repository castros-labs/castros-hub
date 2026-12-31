// What the files of the module that write share. The rest is in core/firebase/serverWrites.ts.
import { collection, doc, Timestamp, type DocumentReference, type Transaction } from 'firebase/firestore/lite';
import type { z } from 'zod';
import { parse } from '../../../core/firebase/documents.ts';
import { getServerDb } from '../../../core/firebase/firestoreLite.ts';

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
