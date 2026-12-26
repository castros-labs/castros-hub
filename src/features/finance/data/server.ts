// What every file that writes shares. All of them talk to the server and never to the local copy.
import { FirebaseError } from 'firebase/app';
import {
  collection,
  deleteField,
  doc,
  runTransaction,
  serverTimestamp,
  type CollectionReference,
  type DocumentReference,
  type Transaction,
} from 'firebase/firestore/lite';
import type { z } from 'zod';
import { getServerDb } from '../../../core/firebase/firestoreLite.ts';
import { trackWrite } from '../../../core/firebase/pendingWrites.ts';
import { parse } from './documents.ts';

export const main = () => doc(getServerDb(), 'finance', 'main');
export const inFinance = (name: string) => collection(main(), name);
export const newId = () => doc(inFinance('transactions')).id;

export const stamp = () => ({ updatedAt: serverTimestamp() });
export const created = () => ({ createdAt: serverTimestamp(), ...stamp() });

/** Everything or nothing, calculated from what is stored now. Nothing stays in a queue. */
export function run<T>(change: (t: Transaction) => Promise<T>): Promise<T> {
  const attempt = () => runTransaction(getServerDb(), change);
  return trackWrite(
    attempt().catch((error: unknown) => {
      // Someone changed it between the read and the write, and the rules answered before the transaction could notice.
      // Reading again says what happened.
      if (error instanceof FirebaseError && error.code === 'permission-denied') return attempt();
      throw error;
    }),
  );
}

/** Changes some fields of `finance/main`, which may not exist yet. */
export function setMain(t: Transaction, fields: Record<string, unknown>): void {
  t.set(main(), { schemaVersion: 1, ...fields, ...stamp() }, { merge: true });
}

export async function read<T>(t: Transaction, name: string, schema: z.ZodType<T>, id: string | undefined): Promise<T | undefined> {
  if (id === undefined) return undefined;
  const data = (await t.get(doc(inFinance(name), id))).data();
  return data && parse(schema, data, name);
}

/** The same text for the same value, whatever the order of the keys. */
export function stable(value: unknown): string | undefined {
  return JSON.stringify(value, (_, item: unknown): unknown =>
    item !== null && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  );
}

/** Only what is different; a field that is gone is deleted. */
export function differences(before: object, after: object): Record<string, unknown> {
  const was = before as Record<string, unknown>;
  const is = after as Record<string, unknown>;
  const changes: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(was), ...Object.keys(is)])) {
    if (stable(was[key]) !== stable(is[key])) changes[key] = is[key] === undefined ? deleteField() : is[key];
  }
  return changes;
}

type AuditEntry = { action: 'delete' | 'restore' | 'recategorize'; summary: string };

/** Append-only (RF-HUB-38). No names or amounts in the summary. */
export const auditEntries = () => collection(getServerDb(), 'audit', 'main', 'entries');
export const auditEntry = (target: DocumentReference | CollectionReference, { action, summary }: AuditEntry) => ({
  at: serverTimestamp(),
  app: 'hub',
  action,
  targetPath: target.path,
  summary,
  schemaVersion: 1,
});

export function writeAudit(t: Transaction, target: DocumentReference, entry: AuditEntry): void {
  t.set(doc(auditEntries()), auditEntry(target, entry));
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
