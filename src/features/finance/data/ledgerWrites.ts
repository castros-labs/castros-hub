// The Ledger Writer of the Hub: the only code here that writes transactions, summaries, statements and the balances
// they move. The app has the same one (castros-finance lib/data/firestore/firestore_ledger_repository.dart).
//
// Every change is one transaction on the server (RF-FIN-10): it reads what is stored now, calculates from that and
// writes everything or nothing. Nothing stays in a queue, so without a connection there is no change.
//
// Balances move by increments, so the same change must never go in twice:
// - another device changed the transaction after it was shown here → the versions differ and the change is refused;
// - the answer of the server was lost and the owner tries again → `tried` knows the version that was written.
import { FirebaseError } from 'firebase/app';
import {
  collection,
  deleteField,
  doc,
  getDocs,
  increment,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  type DocumentReference,
  type Transaction,
} from 'firebase/firestore/lite';
import type { z } from 'zod';
import {
  FinanceAccountSchema,
  FinanceCardStatementSchema,
  FinanceCategorySchema,
  FinanceEntitySchema,
  FinancePaymentMethodSchema,
  FinanceRecurringSchema,
  FinanceThirdPartySchema,
  FinanceTransactionSchema,
  type FinanceCategory,
  type FinanceEntity,
  type FinanceTransaction,
} from '../../../contracts/index.ts';
import { getServerDb } from '../../../core/firebase/firestoreLite.ts';
import { trackWrite } from '../../../core/firebase/pendingWrites.ts';
import { lisbonDate } from '../../../core/i18n/format.ts';
import { addEffects, effectsOf, reverse, type Effects, type LedgerDoc } from '../../../domain/finance/effects.ts';
import { isActive } from '../../../domain/finance/entities.ts';
import {
  isEditable,
  isPending,
  LedgerError,
  needsVersion,
  rebase,
  record,
  type Draft,
  type LedgerSetup,
  type OpenStatement,
  type Recorded,
} from '../../../domain/finance/record.ts';
import { canCategorize, type Applied } from '../../../domain/finance/rules.ts';
import { normalizeText } from '../../../domain/shared/text.ts';
import { docsOf, parse, type Doc } from './documents.ts';

const main = () => doc(getServerDb(), 'finance', 'main');
const inFinance = (name: string) => collection(main(), name);
const newId = () => doc(inFinance('transactions')).id;

const COLLECTIONS: Record<LedgerDoc, string> = {
  account: 'accounts',
  summary: 'summaries',
  statement: 'cardStatements',
  portfolio: 'portfolios',
  thirdParty: 'thirdParties',
  entity: 'entities',
};

const SUMMARY_COUNTERS = [
  'incomeCents',
  'expenseCents',
  'activityInCents',
  'activityOutCents',
  'neutralCents',
  'investedCents',
  'roundUpCents',
  'txCount',
];

// ------------------------------------------------------------------- change

/** One thing the owner is doing to one transaction. The same object is used again when they repeat it. */
export type Change = {
  readonly id: string;
  /** As it was on the screen; absent for a new one. */
  readonly shown: FinanceTransaction | undefined;
  /** Versions this change may have written. */
  readonly tried: Set<string>;
};

export const changeOf = (shown?: Doc<FinanceTransaction>): Change => ({
  id: shown?.id ?? newId(),
  shown: shown?.value,
  tried: new Set(),
});

export const versionOf = (tx: FinanceTransaction | undefined) => tx?.version?.id ?? '';

/** What was written, and how to take it back. */
export type Written = { tx: FinanceTransaction; undo: () => Promise<unknown> };

async function readStored(t: Transaction, { id, shown, tried }: Change): Promise<FinanceTransaction | undefined> {
  const snapshot = await t.get(doc(inFinance('transactions'), id));
  if (!snapshot.exists()) {
    if (shown) throw new LedgerError('gone');
    return undefined;
  }
  const stored = parse(FinanceTransactionSchema, snapshot.data(), 'transactions');
  if (!stored) throw new Error('transaction not readable');
  if (!tried.has(versionOf(stored)) && versionOf(stored) !== versionOf(shown)) {
    throw new LedgerError(stored.deletedAt ? 'gone' : 'changedMeanwhile');
  }
  return stored;
}

/** A change of something that is stored already. */
async function readExisting(t: Transaction, change: Change): Promise<FinanceTransaction> {
  return (await readStored(t, change)) ?? Promise.reject(new LedgerError('gone'));
}

function run<T>(change: Change, work: (t: Transaction, version: string) => Promise<T>): Promise<T> {
  const version = newId();
  change.tried.add(version);
  const attempt = () => runTransaction(getServerDb(), (t) => work(t, version));
  return trackWrite(
    attempt().catch((error: unknown) => {
      // Someone changed it between the read and the write, and the rules answered before the transaction could notice.
      // Reading again says what happened.
      if (error instanceof FirebaseError && error.code === 'permission-denied') return attempt();
      throw error;
    }),
  );
}

// -------------------------------------------------------------------- reads

async function read<T>(t: Transaction, name: string, schema: z.ZodType<T>, id: string | undefined): Promise<T | undefined> {
  if (id === undefined) return undefined;
  const data = (await t.get(doc(inFinance(name), id))).data();
  return data && parse(schema, data, name);
}

async function finder<T>(t: Transaction, name: string, schema: z.ZodType<T>, ids: readonly (string | undefined)[]) {
  const unique = [...new Set(ids)];
  const found = new Map(await Promise.all(unique.map(async (id) => [id, await read(t, name, schema, id)] as const)));
  return (id: string | undefined) => found.get(id);
}

const newestUse = (a: Doc<FinanceEntity>, b: Doc<FinanceEntity>) =>
  (b.value.lastUsedAt ?? '').localeCompare(a.value.lastUsedAt ?? '');

async function entityNamed(t: Transaction, name: string): Promise<{ id: string; name: string } | undefined> {
  const wanted = normalizeText(name);
  if (!wanted) return undefined;
  const found = await getDocs(query(inFinance('entities'), where('normalizedName', '==', wanted)));
  const [first] = docsOf(found.docs, FinanceEntitySchema, { keep: isActive, compare: newestUse }).list;
  if (!first) return undefined;
  // Read again here, so that a merge that starts now makes this one start again.
  const now = await read(t, 'entities', FinanceEntitySchema, first.id);
  if (!now || !isActive(now)) throw new Error('entity merged meanwhile');
  return { id: first.id, name: now.name };
}

/** Everything the draft names, as the server has it. */
async function readSetup(t: Transaction, draft: Draft, stored: FinanceTransaction | undefined): Promise<LedgerSetup> {
  const isTransfer = draft.type === 'transfer';
  const [method, category, thirdParty, entity] = await Promise.all([
    finder(t, 'paymentMethods', FinancePaymentMethodSchema, [draft.methodId]),
    finder(t, 'categories', FinanceCategorySchema, [draft.category.categoryId, stored?.categoryId]),
    read(t, 'thirdParties', FinanceThirdPartySchema, draft.part?.thirdPartyId),
    isTransfer ? undefined : entityNamed(t, draft.entityName),
  ]);
  const account = await finder(t, 'accounts', FinanceAccountSchema, [
    draft.accountId,
    draft.toAccountId,
    stored?.accountId,
    method(draft.methodId)?.accountId,
  ]);
  const paysCard = isTransfer && account(draft.toAccountId)?.creditCard !== undefined;
  const statements = paysCard
    ? await getDocs(query(inFinance('cardStatements'), where('accountId', '==', draft.toAccountId)))
    : undefined;
  return {
    today: lisbonDate(),
    account,
    method,
    category,
    hasThirdParty: () => thirdParty !== undefined,
    statements: statements ? docsOf(statements.docs, FinanceCardStatementSchema).list : [],
    entityNamed: () => entity,
    newEntityId: newId(),
  };
}

/** Its kind decides the effects, except for the types that are always neutral. */
function effects(tx: FinanceTransaction | undefined, category: LedgerSetup['category']): Effects {
  if (!tx) return [];
  const found = category(tx.categoryId);
  if (tx.categoryId !== undefined && !found && (tx.type === 'expense' || tx.type === 'income')) {
    throw new LedgerError('categoryNotFound');
  }
  return effectsOf(tx, found);
}

// ------------------------------------------------------------------- writes

const stamp = () => ({ updatedAt: serverTimestamp() });
const created = () => ({ createdAt: serverTimestamp(), ...stamp() });

/** Only what is different; a field that is gone is deleted. */
function differences(before: FinanceTransaction, after: FinanceTransaction): Record<string, unknown> {
  const was: Record<string, unknown> = { ...before, deletedAt: before.deletedAt ?? null };
  const is: Record<string, unknown> = { ...after, deletedAt: after.deletedAt ?? null };
  const changes: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(was), ...Object.keys(is)])) {
    if (stable(was[key]) !== stable(is[key])) changes[key] = is[key] ?? (key === 'deletedAt' ? null : deleteField());
  }
  return changes;
}

/** The same text for the same value, whatever the order of the keys. */
function stable(value: unknown): string | undefined {
  return JSON.stringify(value, (_, item: unknown): unknown =>
    item !== null && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  );
}

type Put = {
  version: string;
  stored: FinanceTransaction | undefined;
  category: LedgerSetup['category'];
  /** Statement that has to be created with what goes into it. */
  opened?: OpenStatement | undefined;
  newEntity?: FinanceEntity | undefined;
  audit?: { action: 'delete' | 'restore'; summary: string };
};

/** Writes the transaction and what it moves, and returns it as it was written. */
function put(t: Transaction, id: string, next: FinanceTransaction, { version, stored, category, opened, newEntity, audit }: Put): FinanceTransaction {
  const ref = doc(inFinance('transactions'), id);
  const moved = addEffects(reverse(effects(stored, category)), effects(next, category));
  let written = next;
  if (!stored) {
    t.set(ref, { ...next, deletedAt: null, ...created() });
  } else {
    const { version: before, ...rest } = stored;
    const { version: _, ...wanted } = next;
    const changes = differences(rest, wanted);
    written = { ...wanted, ...(before && { version: before }) };
    if (Object.keys(changes).length === 0) return written;
    if (moved.length > 0 || needsVersion(Object.keys(changes))) {
      written.version = { id: version, ...(before && { after: before.id }) };
      changes.version = written.version;
    }
    if (next.deletedAt && 'deletedAt' in changes) changes.deletedAt = Timestamp.fromDate(new Date(next.deletedAt));
    t.update(ref, { ...changes, ...stamp() });
  }
  move(t, moved, opened);
  const startsToCount = next.status === 'confirmed' && stored?.status !== 'confirmed';
  const usedId = next.entityId !== undefined && (next.entityId !== stored?.entityId || startsToCount) ? next.entityId : undefined;
  countEntities(t, moved, usedId, newEntity);
  if (audit) writeAudit(t, ref, audit);
  return written;
}

/** One write per document, all with increments. */
function move(t: Transaction, moved: Effects, opened: OpenStatement | undefined): void {
  const documents = Map.groupBy(
    moved.filter((effect) => effect.doc !== 'entity'),
    ({ doc: kind, id }) => `${kind}/${id}`,
  );
  for (const [first, ...others] of documents.values()) {
    if (!first) continue;
    const fields: Record<string, unknown> = {};
    for (const { field, entry, value } of [first, ...others]) {
      if (entry === undefined) fields[field] = increment(value);
      else fields[field] = { ...(fields[field] as object | undefined), [entry]: increment(value) };
    }
    const ref = doc(inFinance(COLLECTIONS[first.doc]), first.id);
    switch (first.doc) {
      case 'summary':
        // Merge + increment(0): the first transaction of a month creates a complete summary.
        t.set(ref, { ...zeros(SUMMARY_COUNTERS), ...fields, schemaVersion: 1, ...stamp() }, { merge: true });
        break;
      case 'statement': {
        const isNew = opened?.id === first.id;
        const start = isNew && {
          accountId: opened.accountId,
          accountingMonth: opened.period.accountingMonth,
          periodStart: opened.period.start,
          periodEnd: opened.period.end,
          ...zeros(['totalCents', 'paidCents']),
          status: 'open',
          schemaVersion: 1,
        };
        t.set(ref, { ...start, ...fields, ...stamp() }, { merge: true });
        break;
      }
      default:
        // These exist before a transaction can use them: a missing one refuses everything.
        t.update(ref, { ...fields, ...stamp() });
    }
  }
}

const zeros = (fields: readonly string[]) => Object.fromEntries(fields.map((field) => [field, increment(0)]));

/** Statistics of the entities (RF-FIN-25). `usedId` is the one this write starts to use. */
function countEntities(t: Transaction, moved: Effects, usedId: string | undefined, newEntity: FinanceEntity | undefined): void {
  const stats = new Map<string, Record<string, unknown>>(usedId === undefined ? [] : [[usedId, {}]]);
  for (const { doc: kind, id, entry, value } of moved) {
    if (kind === 'entity' && entry !== undefined) stats.set(id, { ...stats.get(id), [entry]: increment(value) });
  }
  for (const [id, categories] of stats) {
    const ref = doc(inFinance('entities'), id);
    const used = id === usedId && { lastUsedAt: Timestamp.now() };
    if (id === usedId && newEntity) {
      t.set(ref, { ...newEntity, categoryStats: categories, ...used, deletedAt: null, ...created() });
    } else {
      // One path per category: a nested map would replace the other ones.
      const paths = Object.fromEntries(Object.entries(categories).map(([category, count]) => [`categoryStats.${category}`, count]));
      t.update(ref, { ...paths, ...used, ...stamp() });
    }
  }
}

/** Append-only (RF-HUB-38). No names or amounts in the summary. */
function writeAudit(t: Transaction, target: DocumentReference, { action, summary }: NonNullable<Put['audit']>): void {
  t.set(doc(collection(getServerDb(), 'audit', 'main', 'entries')), {
    at: serverTimestamp(),
    app: 'hub',
    action,
    targetPath: target.path,
    summary,
    schemaVersion: 1,
  });
}

// ------------------------------------------------------------------ actions

/**
 * Records a new transaction, changes a stored one, or confirms a pending one with what is in the draft (RF-FIN-09…16,
 * 18). Undo deletes the new one, or makes the confirmed one wait again; an edit has none.
 */
export async function save(change: Change, draft: Draft): Promise<Written> {
  /** Of a variable recurring transaction, before this month was confirmed. */
  let lastAmount: number | undefined;
  let hit: string | undefined;
  const tx = await run(change, async (t, version) => {
    lastAmount = undefined;
    const stored = await readStored(t, change);
    const confirms = stored !== undefined && isPending(stored);
    if (stored && !confirms && !isEditable(stored)) throw new LedgerError(stored.deletedAt ? 'gone' : 'readOnly');
    const wanted = stored && change.shown ? rebase(draft, change.shown, stored) : draft;
    const setup = await readSetup(t, wanted, stored);
    const recurring = confirms ? await read(t, 'recurring', FinanceRecurringSchema, stored.recurringId) : undefined;
    const recorded = record(wanted, setup, !stored ? {} : confirms ? { origin: stored } : { before: stored });
    const opened = await ifMissing(t, recorded.statement);
    const written = put(t, change.id, recorded.tx, { version, stored, category: setup.category, opened, newEntity: recorded.newEntity });
    if (stored && confirms && recurring?.variableAmount && recurring.template.amountCents !== written.amountCents) {
      // The amount of this month is the suggestion for the next one.
      lastAmount = recurring.template.amountCents;
      rememberAmount(t, stored, written.amountCents);
    }
    hit = appliedRule(wanted, written, stored);
    return written;
  });
  if (hit !== undefined) countHit(hit);

  const { shown } = change;
  const next = changeOf({ id: change.id, value: tx });
  const undo = shown && isPending(shown) ? () => unconfirm(next, shown, lastAmount) : () => remove(next);
  return { tx, undo };
}

async function ifMissing(t: Transaction, statement: Recorded['statement']): Promise<OpenStatement | undefined> {
  if (!statement) return undefined;
  return (await t.get(doc(inFinance('cardStatements'), statement.id))).exists() ? undefined : statement;
}

function rememberAmount(t: Transaction, { recurringId }: FinanceTransaction, amountCents: number): void {
  if (recurringId !== undefined) t.update(doc(inFinance('recurring'), recurringId), { 'template.amountCents': amountCents, ...stamp() });
}

/** The rule that gave the category, if the transaction did not have it already. */
function appliedRule({ category }: Draft, tx: FinanceTransaction, stored: FinanceTransaction | undefined): string | undefined {
  const isApplied = tx.categoryId === category.categoryId && tx.categorySource === category.source;
  return isApplied && stored?.categoryId !== tx.categoryId ? category.ruleId : undefined;
}

/** A statistic: apart from the transaction, so a rule that was deleted meanwhile refuses nothing. */
function countHit(ruleId: string): void {
  updateDoc(doc(inFinance('categoryRules'), ruleId), { hits: increment(1), lastHitAt: Timestamp.now(), ...stamp() }).catch(() => undefined);
}

/** A change that needs nothing but the transaction and its category. `next` undefined: it is done already. */
function transition(
  change: Change,
  next: (stored: FinanceTransaction) => FinanceTransaction | undefined,
  { audit, also }: { audit?: Put['audit']; also?: (t: Transaction, stored: FinanceTransaction) => void } = {},
): Promise<FinanceTransaction> {
  return run(change, async (t, version) => {
    const stored = await readExisting(t, change);
    const wanted = next(stored);
    if (!wanted) return stored;
    const category = await finder<FinanceCategory>(t, 'categories', FinanceCategorySchema, [stored.categoryId, wanted.categoryId]);
    const written = put(t, change.id, wanted, { version, stored, category, ...(audit && { audit }) });
    also?.(t, stored);
    return written;
  });
}

/** Gives the category a rule decided, if there is still none (RF-FIN-26). False: it has one by now. */
export async function categorize(change: Change, { categoryId, source, ruleId }: Applied['result']): Promise<boolean> {
  let isDone = false;
  await transition(change, (stored) => {
    isDone = !stored.deletedAt && canCategorize(stored);
    return isDone ? { ...stored, categoryId, categorySource: source } : undefined;
  });
  if (isDone) countHit(ruleId);
  return isDone;
}

/** Back to what was waiting, before it was confirmed here. */
const unconfirm = (change: Change, pending: FinanceTransaction, lastAmount: number | undefined) =>
  transition(change, (stored) => (stored.status === 'pending' ? undefined : pending), {
    also: (t, stored) => {
      if (lastAmount !== undefined) rememberAmount(t, stored, lastAmount);
    },
  });

/** Soft delete, audited (RF-FIN-20). */
export async function remove(change: Change): Promise<Written> {
  const tx = await transition(
    change,
    (stored) => {
      if (stored.deletedAt) return undefined;
      if (!isEditable(stored)) throw new LedgerError('readOnly');
      return { ...stored, deletedAt: new Date().toISOString() };
    },
    { audit: { action: 'delete', summary: 'Movimento eliminado' } },
  );
  const next = changeOf({ id: change.id, value: tx });
  return { tx, undo: () => restore(next) };
}

const restore = (change: Change) =>
  transition(change, (stored) => (stored.deletedAt ? { ...stored, deletedAt: null } : undefined), {
    audit: { action: 'restore', summary: 'Eliminação desfeita' },
  });

/** "Saltar este mês": it stays in the history of the recurring transaction, without effects (RF-FIN-18). */
export const skip = (change: Change) => setStatus(change, 'skipped');
export const unskip = (change: Change) => setStatus(change, 'pending');

async function setStatus(change: Change, status: 'pending' | 'skipped'): Promise<Written> {
  const tx = await transition(change, (stored) => {
    if (stored.deletedAt) throw new LedgerError('gone');
    if (stored.status === 'confirmed') throw new LedgerError('readOnly');
    return stored.status === status ? undefined : { ...stored, status };
  });
  const next = changeOf({ id: change.id, value: tx });
  return { tx, undo: () => setStatus(next, status === 'pending' ? 'skipped' : 'pending') };
}
