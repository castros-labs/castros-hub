// What every file of the module that writes shares. The rest is in core/firebase/serverWrites.ts.
import { collection, doc, serverTimestamp, type DocumentReference, type Transaction } from 'firebase/firestore/lite';
import type { z } from 'zod';
import { parse } from '../../../core/firebase/documents.ts';
import { getServerDb } from '../../../core/firebase/firestoreLite.ts';
import { stamp, writeAudit } from '../../../core/firebase/serverWrites.ts';

export const main = () => doc(getServerDb(), 'finance', 'main');
export const inFinance = (name: string) => collection(main(), name);
export const newId = () => doc(inFinance('transactions')).id;

/** Changes some fields of `finance/main`, which may not exist yet. */
export function setMain(t: Transaction, fields: Record<string, unknown>): void {
  t.set(main(), { schemaVersion: 1, ...fields, ...stamp() }, { merge: true });
}

export async function read<T>(t: Transaction, name: string, schema: z.ZodType<T>, id: string | undefined): Promise<T | undefined> {
  if (id === undefined) return undefined;
  const data = (await t.get(doc(inFinance(name), id))).data();
  return data && parse(schema, data, name);
}

/**
 * Deletes a document for good, with the ones that only exist because of it. The other devices only ask for changes and
 * would never notice (RF-HUB-42).
 */
export function deleteForGood(t: Transaction, ref: DocumentReference, summary: string, others: readonly DocumentReference[] = []): void {
  for (const each of [ref, ...others]) t.delete(each);
  setMain(t, { lastDeletionAt: serverTimestamp() });
  writeAudit(t, ref, { action: 'delete', summary });
}
