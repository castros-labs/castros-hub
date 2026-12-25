// Pages of audit/main/entries (RF-HUB-39), straight from the server: it is not worth a copy in the browser.
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  Timestamp,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore/lite';
import { getServerDb } from '../../core/firebase/firestoreLite.ts';
import { startOfLisbonDay } from '../../core/i18n/format.ts';
import { addDays } from '../../domain/shared/dates.ts';
import { AUDIT_ACTIONS, AUDIT_APPS, type AuditSearch } from './search.ts';

const PAGE = 25;

export type AuditEntry = { id: string; at: Date | null; app: string; action: string; targetPath: string; summary: string };
export type AuditPage = {
  entries: AuditEntry[];
  /** Where the next page starts, when there is one. */
  next: QueryDocumentSnapshot | undefined;
};

const labelOf = (labels: Record<string, string>, value: string) => (Object.hasOwn(labels, value) ? labels[value] : undefined) ?? value;

function entryOf(document: QueryDocumentSnapshot): AuditEntry {
  const data = document.data();
  const text = (field: string) => (typeof data[field] === 'string' ? data[field] : '');
  return {
    id: document.id,
    at: data.at instanceof Timestamp ? data.at.toDate() : null,
    app: labelOf(AUDIT_APPS, text('app')),
    action: labelOf(AUDIT_ACTIONS, text('action')),
    targetPath: text('targetPath'),
    summary: text('summary'),
  };
}

/** The latest first. App and action use indexes 21 and 22. */
export async function readAudit({ app, acao, de, ate }: AuditSearch, after?: QueryDocumentSnapshot): Promise<AuditPage> {
  const constraints: QueryConstraint[] = [];
  if (app) constraints.push(where('app', '==', app));
  if (acao) constraints.push(where('action', '==', acao));
  if (de) constraints.push(where('at', '>=', Timestamp.fromDate(startOfLisbonDay(de))));
  if (ate) constraints.push(where('at', '<', Timestamp.fromDate(startOfLisbonDay(addDays(ate, 1)))));
  constraints.push(orderBy('at', 'desc'));
  if (after) constraints.push(startAfter(after));
  // One more, to know whether there is another page.
  const { docs } = await getDocs(query(collection(getServerDb(), 'audit', 'main', 'entries'), ...constraints, limit(PAGE + 1)));
  const shown = docs.slice(0, PAGE);
  return { entries: shown.map(entryOf), next: docs.length > PAGE ? shown.at(-1) : undefined };
}
