// What every feature that writes to the main project shares. All of it talks to the server and never to the local copy.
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
import { stable } from '../../domain/shared/stable.ts';
import { getServerDb } from './firestoreLite.ts';
import { trackWrite } from './pendingWrites.ts';

export const stamp = () => ({ updatedAt: serverTimestamp() });
export const created = () => ({ createdAt: serverTimestamp(), ...stamp() });

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Everything or nothing, calculated from what is stored now. Nothing stays in a queue. */
export function run<T>(change: (t: Transaction) => Promise<T>, tries = 2): Promise<T> {
  const attempt = async (left: number): Promise<T> => {
    try {
      return await runTransaction(getServerDb(), change);
    } catch (error) {
      // Someone changed it between the read and the write, and the rules answered before the transaction could notice.
      // Reading again says what happened.
      if (!(error instanceof FirebaseError) || error.code !== 'permission-denied' || left <= 1) throw error;
      await pause(Math.random() * 200);
      return attempt(left - 1);
    }
  };
  return trackWrite(attempt(tries));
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

type AuditEntry = { action: 'delete' | 'restore' | 'recategorize' | 'bridgeReversal'; summary: string };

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
