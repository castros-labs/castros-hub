// Accounts, payment methods, categories and the setup wizard (RF-FIN-01…05, 07, 21). The app has the same in
// lib/data/firestore/firestore_setup_repository.dart.
//
// Every change is one transaction on the server. It starts from what is stored now, so what another device changed
// meanwhile stays, and doing the same twice changes nothing: the ids of new documents are chosen before (`newId`).
// Balances belong to the Ledger Writer: here one only follows a corrected opening balance.
import {
  deleteField,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  Timestamp,
  where,
  type Query,
  type Transaction,
} from 'firebase/firestore/lite';
import {
  FinanceAccountSchema,
  FinanceCardStatementSchema,
  FinanceCategoryRuleSchema,
  FinanceCategorySchema,
  FinancePaymentMethodSchema,
  FinancePortfolioSchema,
  type FinanceAccount,
  type FinanceCategory,
  type FinancePaymentMethod,
} from '../../../contracts/index.ts';
import { lisbonDate } from '../../../core/i18n/format.ts';
import { compact, LedgerError } from '../../../domain/finance/record.ts';
import { INITIAL_CATEGORIES, STARTER_RULES } from '../../../domain/finance/seed.ts';
import {
  draftOf,
  KIND_OF_GROUP,
  methodDraftOf,
  nextOrder,
  planAccount,
  planMethod,
  rebased,
  rebasedAccount,
  roundUpPortfolio,
  roundUpPortfolioId,
  type AccountDraft,
  type MethodDraft,
} from '../../../domain/finance/setup.ts';
import { docsOf } from '../../../core/firebase/documents.ts';
import { ifMissing, openedStatement } from './ledgerWrites.ts';
import { created, differences, run, stamp } from '../../../core/firebase/serverWrites.ts';
import { deleteForGood, inFinance, main, read, setMain } from './server.ts';

const account = (id: string) => doc(inFinance('accounts'), id);
const method = (id: string) => doc(inFinance('paymentMethods'), id);
const category = (id: string) => doc(inFinance('categories'), id);

const readAccount = (t: Transaction, id: string) => read(t, 'accounts', FinanceAccountSchema, id);
const readMethod = (t: Transaction, id: string) => read(t, 'paymentMethods', FinancePaymentMethodSchema, id);
const readCategory = (t: Transaction, id: string) => read(t, 'categories', FinanceCategorySchema, id);

/** Whether any of them finds something. */
async function anyOf(...queries: Query[]): Promise<boolean> {
  const found = await Promise.all(queries.map((each) => getDocs(query(each, limit(1)))));
  return found.some((snapshot) => !snapshot.empty);
}

// ---------------------------------------------------------------- accounts

const DELETED_PAGE = 20;

/** Deleted transactions do not count, but they are only told apart here. A whole page of them gives the safe answer. */
async function hasTransactionsBefore(id: string, date: string): Promise<boolean> {
  const transactions = inFinance('transactions');
  const [from, to] = await Promise.all([
    getDocs(
      query(transactions, where('accountId', '==', id), where('transactionDate', '<', date), orderBy('transactionDate', 'desc'), limit(DELETED_PAGE)),
    ),
    getDocs(query(transactions, where('toAccountId', '==', id))),
  ]);
  const isKept = (data: Record<string, unknown>) => (data.deletedAt ?? null) === null;
  return (
    from.size === DELETED_PAGE ||
    from.docs.some((each) => isKept(each.data())) ||
    to.docs.some((each) => isKept(each.data()) && String(each.data().transactionDate) < date)
  );
}

/** `shown` is the account as the form got it; absent for a new one. */
export async function saveAccount(id: string, draft: AccountDraft, shown?: FinanceAccount): Promise<void> {
  // Only for its place in the list, so it does not need to be the same as in the transaction.
  const order = shown?.order ?? nextOrder(docsOf((await getDocs(inFinance('accounts'))).docs, FinanceAccountSchema).list);
  await run(async (t) => {
    const stored = await readAccount(t, id);
    if (!stored && shown) throw new LedgerError('accountGone');
    const wanted = stored && shown ? rebasedAccount(draft, draftOf(shown), draftOf(stored)) : draft;
    const plan = planAccount(id, wanted, stored, lisbonDate());
    // Read after the account: a transaction recorded after this moves its balance, and everything starts again.
    if (stored && wanted.openingDate > stored.openingDate && (await hasTransactionsBefore(id, wanted.openingDate))) {
      throw new LedgerError('openingDateAfterTransactions');
    }
    const payer = plan.account.creditCard?.paymentAccountId;
    if (payer !== undefined && payer !== stored?.creditCard?.paymentAccountId && !(await readAccount(t, payer))) {
      throw new LedgerError('accountNotFound');
    }
    const opened = await ifMissing(t, plan.opened);

    const { openingBalanceCents } = plan.account;
    const fields = {
      ...plan.account,
      balanceCents: stored?.balanceCents ?? openingBalanceCents,
      order: stored?.order ?? order,
      archived: stored?.archived ?? false,
      schemaVersion: 1,
    };
    const next = FinanceAccountSchema.parse(compact(fields));
    if (stored) {
      const changes = differences(stored, next);
      const difference = openingBalanceCents - stored.openingBalanceCents;
      if (difference !== 0) changes.balanceCents = increment(difference);
      if (Object.keys(changes).length > 0) t.update(account(id), { ...changes, ...stamp() });
    } else {
      t.set(account(id), { ...next, ...created() });
    }
    for (const [statement, cents] of plan.totals) {
      t.set(
        doc(inFinance('cardStatements'), statement),
        { ...(opened?.id === statement && openedStatement(opened)), totalCents: increment(cents), ...stamp() },
        { merge: true },
      );
    }
  });
}

export const setAccountArchived = (id: string, archived: boolean): Promise<void> =>
  run(async (t) => {
    const stored = await readAccount(t, id);
    if (!stored) throw new LedgerError('accountGone');
    if (stored.archived !== archived) t.update(account(id), { archived, ...stamp() });
  });

/** Without a value the account has no buffer (RF-FIN-08). */
export const saveBuffer = (id: string, operationalBufferCents: number | undefined): Promise<void> =>
  run(async (t) => {
    const stored = await readAccount(t, id);
    if (!stored) throw new LedgerError('accountGone');
    const { operationalBufferCents: _, ...rest } = stored;
    const changes = differences(stored, FinanceAccountSchema.parse(compact({ ...rest, operationalBufferCents })));
    if (Object.keys(changes).length > 0) t.update(account(id), { ...changes, ...stamp() });
  });

/** Only an account that nothing refers to; the others are archived (RF-FIN-04). Deleted transactions count too. */
export const deleteAccount = (id: string): Promise<void> =>
  run(async (t) => {
    if (!(await t.get(account(id))).exists()) return;
    const transactions = inFinance('transactions');
    const isUsed = await anyOf(
      query(transactions, where('accountId', '==', id)),
      query(transactions, where('toAccountId', '==', id)),
      query(inFinance('paymentMethods'), where('accountId', '==', id)),
      query(inFinance('accounts'), where('creditCard.paymentAccountId', '==', id)),
    );
    if (isUsed) throw new LedgerError('accountInUse');
    // Only the opening debt can be in them.
    const statements = docsOf((await getDocs(query(inFinance('cardStatements'), where('accountId', '==', id)))).docs, FinanceCardStatementSchema);
    deleteForGood(t, account(id), 'Conta sem utilização apagada', [
      // Nothing uses the account, so its Round Up portfolio never received anything.
      doc(inFinance('portfolios'), roundUpPortfolioId(id)),
      ...statements.list.map((statement) => doc(inFinance('cardStatements'), statement.id)),
    ]);
  });

// ----------------------------------------------------------------- methods

/** `shown` is the method as the form got it; absent for a new one. `makeDefault`: chosen when an expense is recorded. */
export async function saveMethod(id: string, draft: MethodDraft, makeDefault: boolean, shown?: FinancePaymentMethod): Promise<void> {
  const order = shown?.order ?? nextOrder(docsOf((await getDocs(inFinance('paymentMethods'))).docs, FinancePaymentMethodSchema).list);
  await run(async (t) => {
    const stored = await readMethod(t, id);
    if (!stored && shown) throw new LedgerError('methodGone');
    const wanted = stored && shown ? rebased(draft, methodDraftOf(shown), methodDraftOf(stored)) : draft;
    const debited = await readAccount(t, wanted.accountId);
    if (!debited) throw new LedgerError('accountNotFound');
    const plan = planMethod(wanted, debited, stored);
    // One that exists stays as it is: the owner can rename it later.
    const portfolio = plan.roundUp && doc(inFinance('portfolios'), plan.roundUp.destinationPortfolioId);
    const isNewPortfolio = portfolio !== undefined && !(await t.get(portfolio)).exists();

    const next = FinancePaymentMethodSchema.parse(
      compact({ ...plan, order: stored?.order ?? order, archived: stored?.archived ?? false, schemaVersion: 1 }),
    );
    if (stored) {
      const changes = differences(stored, next);
      if (Object.keys(changes).length > 0) t.update(method(id), { ...changes, ...stamp() });
    } else {
      t.set(method(id), { ...next, ...created() });
    }
    if (isNewPortfolio) t.set(portfolio, { ...FinancePortfolioSchema.parse(roundUpPortfolio(wanted.accountId, debited)), ...created() });
    if (makeDefault) setMain(t, { defaultPaymentMethodId: id });
  });
}

/** One that is not offered any more cannot be the one that comes chosen. */
async function isDefault(t: Transaction, id: string): Promise<boolean> {
  return (await t.get(main())).data()?.defaultPaymentMethodId === id;
}

export const setMethodArchived = (id: string, archived: boolean): Promise<void> =>
  run(async (t) => {
    const [stored, wasDefault] = [await readMethod(t, id), await isDefault(t, id)];
    if (!stored) throw new LedgerError('methodGone');
    if (stored.archived !== archived) t.update(method(id), { archived, ...stamp() });
    if (archived && wasDefault) setMain(t, { defaultPaymentMethodId: deleteField() });
  });

export const deleteMethod = (id: string): Promise<void> =>
  run(async (t) => {
    const [snapshot, wasDefault] = [await t.get(method(id)), await isDefault(t, id)];
    if (!snapshot.exists()) return;
    if (await anyOf(query(inFinance('transactions'), where('paymentMethodId', '==', id)))) throw new LedgerError('methodInUse');
    deleteForGood(t, method(id), 'Método de pagamento sem utilização apagado');
    if (wasDefault) setMain(t, { defaultPaymentMethodId: deleteField() });
  });

// -------------------------------------------------------------- categories

/** Creates the initial ones that do not exist yet; the ones that were renamed stay as they are. Says how many. */
export const createInitialCategories = (): Promise<number> =>
  run(async (t) => {
    const all = await Promise.all([...INITIAL_CATEGORIES].map(async ([id, value]) => ({ id, value, isNew: !(await t.get(category(id))).exists() })));
    const missing = all.filter(({ isNew }) => isNew);
    for (const { id, value } of missing) t.set(category(id), { ...value, ...created() });
    return missing.length;
  });

/** The group and the kind of a category never change: past summaries were counted with them. */
export async function saveCategory(id: string, draft: Pick<FinanceCategory, 'name' | 'icon' | 'group'>, shown?: FinanceCategory): Promise<void> {
  const order = shown?.order ?? nextOrder(docsOf((await getDocs(inFinance('categories'))).docs, FinanceCategorySchema).list);
  await run(async (t) => {
    const stored = await readCategory(t, id);
    if (!stored) {
      if (shown) throw new LedgerError('categoryGone');
      if (draft.group === 'neutral') throw new LedgerError('systemCategory');
      const next = { ...draft, kind: KIND_OF_GROUP[draft.group], system: false, order, archived: false, schemaVersion: 1 };
      t.set(category(id), { ...FinanceCategorySchema.parse(next), ...created() });
      return;
    }
    const { name, icon } = shown ? rebased({ name: draft.name, icon: draft.icon }, { name: shown.name, icon: shown.icon }, { name: stored.name, icon: stored.icon }) : draft;
    const changes = differences(stored, FinanceCategorySchema.parse({ ...stored, name, icon }));
    if (Object.keys(changes).length > 0) t.update(category(id), { ...changes, ...stamp() });
  });
}

export const setCategoryArchived = (id: string, archived: boolean): Promise<void> =>
  run(async (t) => {
    const stored = await readCategory(t, id);
    if (!stored) throw new LedgerError('categoryGone');
    if (stored.system) throw new LedgerError('systemCategory');
    if (stored.archived !== archived) t.update(category(id), { archived, ...stamp() });
  });

// ------------------------------------------------------------------ common

/** The new places of a list, whole or not at all. */
export const savePlaces = (name: 'accounts' | 'paymentMethods' | 'categories', places: ReadonlyMap<string, number>): Promise<void> =>
  run(async (t) => {
    const all = [...places].map(([id, order]) => ({ ref: doc(inFinance(name), id), order }));
    const found = await Promise.all(all.map(({ ref }) => t.get(ref)));
    if (found.some((snapshot) => !snapshot.exists())) throw new LedgerError('orderChanged');
    for (const { ref, order } of all) t.update(ref, { order, ...stamp() });
  });

/** Only the ones that do not exist yet, so a rule the owner changed stays as it is. Says how many. */
export const addStarterRules = (ids: readonly string[]): Promise<number> =>
  run(async (t) => {
    const all = await Promise.all(
      ids.map(async (id) => {
        const ref = doc(inFinance('categoryRules'), id);
        return { ref, value: STARTER_RULES.get(id), isNew: !(await t.get(ref)).exists() };
      }),
    );
    const missing = all.filter(({ value, isNew }) => value && isNew);
    for (const { ref, value } of missing) t.set(ref, { ...FinanceCategoryRuleSchema.parse(value), ...created() });
    return missing.length;
  });

/** The invitation to the wizard goes away (RF-FIN-01). */
export const completeSetup = (): Promise<void> =>
  run((t) => {
    setMain(t, { onboardingCompletedAt: Timestamp.now() });
    return Promise.resolve();
  });
