// What the Finance module reads. Nothing here writes: see ledgerWrites.ts and entityWrites.ts.
// Reference collections come from the local copy, and only their changes are read from the server (RF-HUB-42).
import {
  collection,
  doc,
  documentId,
  FieldPath,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import type { z } from 'zod';
import {
  FinanceAccountSchema,
  FinanceCardStatementSchema,
  FinanceCategoryRuleSchema,
  FinanceCategorySchema,
  FinanceEntitySchema,
  FinanceMonthSummarySchema,
  FinancePaymentMethodSchema,
  FinanceRecurringSchema,
  FinanceSettingsSchema,
  FinanceThirdPartySchema,
  FinanceTransactionSchema,
  type FinanceMonthSummary,
  type FinanceSettings,
  type FinanceTransaction,
} from '../../../contracts/index.ts';
import { SYNC_KEY_PREFIX, watchCached } from '../../../core/firebase/cachedCollection.ts';
import { getDb } from '../../../core/firebase/firestore.ts';
import { liveStore, liveStores, type LiveStore } from '../../../core/live.ts';
import { docsOf, parse, type Doc, type Docs } from './documents.ts';

const main = () => doc(getDb(), 'finance', 'main');
const inFinance = (name: string) => collection(main(), name);
const transactions = () => inFinance('transactions');

type Order<T> = (a: Doc<T>, b: Doc<T>) => number;

function reference<T>(name: string, schema: z.ZodType<T>, compare: Order<T>): LiveStore<Docs<T>> {
  return liveStore(
    (next, fail) => watchCached(inFinance(name), main(), (snap) => next(docsOf(snap.docs, schema, { compare })), fail),
    Infinity,
  );
}

const byOrder = (a: Doc<{ order: number; name: string }>, b: Doc<{ order: number; name: string }>) =>
  a.value.order - b.value.order || a.value.name.localeCompare(b.value.name, 'pt');
const byName = (a: Doc<{ name: string }>, b: Doc<{ name: string }>) => a.value.name.localeCompare(b.value.name, 'pt');
const byId = (a: Doc<unknown>, b: Doc<unknown>) => (a.id < b.id ? -1 : 1);

export const accounts = reference('accounts', FinanceAccountSchema, byOrder);
export const categories = reference('categories', FinanceCategorySchema, byOrder);
export const paymentMethods = reference('paymentMethods', FinancePaymentMethodSchema, byOrder);
export const thirdParties = reference('thirdParties', FinanceThirdPartySchema, byName);
export const cardStatements = reference('cardStatements', FinanceCardStatementSchema, byId);
export const recurring = reference('recurring', FinanceRecurringSchema, byId);
/** Also the ones that were merged into another: they say where to (domain/finance/entities.ts). */
export const entities = reference('entities', FinanceEntitySchema, byName);
export const categoryRules = reference('categoryRules', FinanceCategoryRuleSchema, (a, b) => a.value.priority - b.value.priority || byId(a, b));

/** Time of the last answer of the server, kept for the next time without a connection. */
const FRESH_KEY = `${SYNC_KEY_PREFIX}finance`;

/** `at` is null while the server answers; otherwise, when it last did. Undefined: never on this device. */
export type Freshness = { at: Date | null | undefined };

function lastAnswer(): Date | undefined {
  const at = Number(localStorage.getItem(FRESH_KEY));
  return at > 0 ? new Date(at) : undefined;
}

export const freshness = liveStore<Freshness>((next, fail) => {
  let isFresh = false;
  return onSnapshot(
    main(),
    { includeMetadataChanges: true },
    ({ metadata }) => {
      if (!metadata.fromCache || isFresh) localStorage.setItem(FRESH_KEY, String(Date.now()));
      isFresh = !metadata.fromCache;
      next({ at: isFresh ? null : lastAnswer() });
    },
    fail,
  );
});

/** Null when there are none, or they cannot be read. */
export const settings = liveStore<FinanceSettings | null>((next, fail) =>
  onSnapshot(main(), (snap) => next(parse(FinanceSettingsSchema, snap.data() ?? {}, 'main') ?? null), fail),
);

/** Summaries by month, from the oldest to the newest. The key is `summaryKey`. */
export const summaryKey = (first: string, last: string) => `${first}/${last}`;

export const summaries = liveStores((key) => {
  const [first = '', last = ''] = key.split('/');
  return liveStore<Docs<FinanceMonthSummary>>((next, fail) =>
    onSnapshot(
      query(inFinance('summaries'), where(documentId(), '>=', first), where(documentId(), '<=', last)),
      (snap) => next(docsOf(snap.docs, FinanceMonthSummarySchema)),
      fail,
    ),
  );
});

export type Transactions = Docs<FinanceTransaction>;

const isKept = (tx: FinanceTransaction) => !tx.deletedAt;
/** The newest first; the same day keeps a fixed order. */
const newest: Order<FinanceTransaction> = (a, b) =>
  a.value.transactionDate === b.value.transactionDate
    ? byId(a, b)
    : a.value.transactionDate < b.value.transactionDate
      ? 1
      : -1;

function found(queries: () => Query[], keep: (tx: FinanceTransaction) => boolean = () => true): LiveStore<Transactions> {
  return liveStore((next, fail) => {
    const parts: (QueryDocumentSnapshot[] | undefined)[] = queries().map(() => undefined);
    const stops = queries().map((q, i) =>
      onSnapshot(
        q,
        (snap) => {
          parts[i] = snap.docs;
          if (parts.includes(undefined)) return;
          // A transaction can come from more than one query.
          const unique = new Map(parts.flatMap((docs) => docs ?? []).map((d) => [d.id, d]));
          next(docsOf([...unique.values()], FinanceTransactionSchema, { compare: newest, keep: (tx) => isKept(tx) && keep(tx) }));
        },
        fail,
      ),
    );
    return () => stops.forEach((stop) => stop());
  });
}

const equal = (field: string, value: string) => query(transactions(), where(field, '==', value));

export const monthTransactions = liveStores((month) =>
  found(() => [query(equal('accountingMonth', month), orderBy('transactionDate', 'desc'))]),
);

/** Purchases, refunds and payments of a card statement. */
export const statementTransactions = liveStores((id) =>
  found(() => [
    equal('statementId', id),
    query(transactions(), where(new FieldPath('statementPayments', id), '>', 0)),
  ]),
);

/** The past ones of a recurring transaction. */
export const recurringTransactions = liveStores((id) => found(() => [equal('recurringId', id)]));

export const thirdPartyTransactions = liveStores((id) => found(() => [equal('thirdParty.thirdPartyId', id)]));

/** Key: `entityId/first day`. */
export const entityKey = (id: string, first: string) => `${id}/${first}`;

export const entityTransactions = liveStores((key) => {
  const [id = '', first = ''] = key.split('/');
  return found(() => [
    query(equal('entityId', id), where('transactionDate', '>=', first), orderBy('transactionDate', 'desc')),
  ]);
});

/** Key: `first/last/categoryId`; without a category, "Por categorizar". */
export const categoryKey = (first: string, last: string, categoryId: string) => `${first}/${last}/${categoryId}`;

export const categoryTransactions = liveStores((key) => {
  const [first = '', last = '', ...rest] = key.split('/');
  const categoryId = rest.join('/');
  if (!categoryId) {
    // Firestore cannot look for a field that is missing, but the source says the same.
    return found(
      () => [equal('categorySource', 'uncategorized')],
      (tx) => tx.categoryId === undefined && tx.accountingMonth >= first && tx.accountingMonth <= last,
    );
  }
  return found(() => [
    query(
      equal('categoryId', categoryId),
      where('accountingMonth', '>=', first),
      where('accountingMonth', '<=', last),
      orderBy('accountingMonth'),
      orderBy('transactionDate', 'desc'),
    ),
  ]);
});

/** What "Testar" tries a rule on. Counted before the deleted ones are left out. */
export const LATEST = 200;
export const latestTransactions = found(() => [query(transactions(), orderBy('transactionDate', 'desc'), limit(LATEST))]);

/** Without a category, of any month. */
export const uncategorizedTransactions = categoryTransactions(categoryKey('', '9999-12', ''));

/** Waiting to be confirmed. They do not count in any balance or total yet. */
export const pendingTransactions = found(() => [query(equal('status', 'pending'), orderBy('transactionDate'))]);

/** One transaction; null when it does not exist, was deleted or cannot be read. */
export const oneTransaction = liveStores((id) =>
  liveStore<FinanceTransaction | null>((next, fail) =>
    onSnapshot(
      doc(transactions(), id),
      (snap) => {
        const data = snap.data();
        const tx = data && parse(FinanceTransactionSchema, data, 'transactions');
        next(tx && isKept(tx) ? tx : null);
      },
      fail,
    ),
  ),
);
