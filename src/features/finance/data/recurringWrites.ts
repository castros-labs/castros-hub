// What repeats every month (RF-FIN-18). The app has the same in lib/data/firestore/firestore_recurring_repository.dart.
//
// The Hub and every phone create the months that are due. Each month has a fixed id, for its transaction and for its
// write receipt, and the server takes a receipt only once: whoever comes second creates nothing.
import { doc, serverTimestamp, type Transaction } from 'firebase/firestore/lite';
import {
  FinanceAccountSchema,
  FinanceCategorySchema,
  FinancePaymentMethodSchema,
  FinanceRecurringSchema,
  FinanceThirdPartySchema,
  FinanceTransactionSchema,
  type FinanceRecurring,
} from '../../../contracts/index.ts';
import { lisbonDate } from '../../../core/i18n/format.ts';
import { suggestCategory, type CategorizeInput } from '../../../domain/finance/categorize.ts';
import { LedgerError, type Draft } from '../../../domain/finance/record.ts';
import { advance, datesUntil } from '../../../domain/finance/recurring.ts';
import { needsReview, occurrence, recurringOf, restarted, type RecurringSchedule } from '../../../domain/finance/recurringTemplate.ts';
import { monthOf } from '../../../domain/shared/dates.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { parse, type Doc } from '../../../core/firebase/documents.ts';
import { entityNamed, finder, readSetup } from './ledgerWrites.ts';
import { created, differences, run, stamp } from '../../../core/firebase/serverWrites.ts';
import { deleteForGood, inFinance, newId } from './server.ts';

const recurring = (id: string) => doc(inFinance('recurring'), id);

async function readRecurring(t: Transaction, id: string): Promise<FinanceRecurring | undefined> {
  const data = (await t.get(recurring(id))).data();
  if (!data) return undefined;
  const value = parse(FinanceRecurringSchema, data, 'recurring');
  if (!value) throw new Error('recurring not readable');
  return value;
}

function update(t: Transaction, id: string, before: FinanceRecurring, after: FinanceRecurring): void {
  const changes = differences(before, FinanceRecurringSchema.parse(after));
  if (Object.keys(changes).length > 0) t.update(recurring(id), { ...changes, ...stamp() });
}

/** What the owner decides: the dates move by themselves, and a merchant can be renamed or merged meanwhile. */
function decided({ template: { entityId: _, entityName: __, ...template }, dayOfMonth, variableAmount, endMonth }: FinanceRecurring) {
  return stable({ template, dayOfMonth, variableAmount, endMonth });
}

/** One thing the owner is doing to one recurring transaction. The same object is used again when they repeat it. */
export type RecurringChange = {
  readonly id: string;
  /** As it was on the screen; absent for a new one. */
  readonly shown: FinanceRecurring | undefined;
  /** What this change may have written: the answer of the server can be lost. */
  readonly tried: Set<string | undefined>;
};

export const recurringChange = (shown?: Doc<FinanceRecurring>): RecurringChange => ({
  id: shown?.id ?? newId(),
  shown: shown?.value,
  tried: new Set(),
});

/** Creates one, or changes the months that follow. `after` is the month of the transaction it was copied from. */
export const saveRecurring = ({ id, shown, tried }: RecurringChange, draft: Draft, schedule: RecurringSchedule, after?: string): Promise<FinanceRecurring> =>
  run(async (t) => {
    const before = await readRecurring(t, id);
    if (!before && shown) throw new LedgerError('recurringGone');
    if (before && shown && decided(before) !== decided(shown) && !tried.has(decided(before))) throw new LedgerError('recurringChanged');
    const next = recurringOf(draft, schedule, await readSetup(t, draft), { before, after });
    tried.add(decided(next));
    if (before) update(t, id, before, next);
    else t.set(recurring(id), { ...FinanceRecurringSchema.parse(next), ...created() });
    return next;
  });

/** Starting again never creates the months in which it was stopped. */
export const setRecurringActive = (id: string, active: boolean): Promise<void> =>
  run(async (t) => {
    const before = await readRecurring(t, id);
    if (!before) throw new LedgerError('recurringGone');
    if (before.active !== active) update(t, id, before, active ? restarted(before, lisbonDate()) : { ...before, active: false });
  });

/** The transactions it created stay, the pending ones too. */
export const deleteRecurring = (id: string): Promise<void> =>
  run(async (t) => {
    if ((await t.get(recurring(id))).exists()) deleteForGood(t, recurring(id), 'Movimento recorrente apagado');
  });

/** What gives a category to a template that has none. */
export type Suggest = Pick<CategorizeInput, 'rules' | 'kindOf'>;

/**
 * Creates the pending transactions of the months that are due, and says how many. The page only asks because its local
 * copy says that there may be some: everything is decided here with what the server has now. A month that exists already
 * is left as it is, whatever its state.
 */
export const createMonths = (id: string, suggest: Suggest): Promise<number> =>
  run(async (t) => {
    const before = await readRecurring(t, id);
    const dates = before ? datesUntil(before, lisbonDate()) : [];
    if (!before || dates.length === 0) return 0;
    const { template } = before;

    const [method, thirdParty, category] = await Promise.all([
      finder(t, 'paymentMethods', FinancePaymentMethodSchema, [template.paymentMethodId]),
      finder(t, 'thirdParties', FinanceThirdPartySchema, [template.thirdParty?.thirdPartyId]),
      finder(t, 'categories', FinanceCategorySchema, [template.categoryId]),
    ]);
    const paidWith = method(template.paymentMethodId);
    const account = await finder(t, 'accounts', FinanceAccountSchema, [template.accountId, template.toAccountId, paidWith?.accountId]);
    if (needsReview(before, { account, method, thirdParty, category })) return 0;

    const entity = template.type === 'transfer' ? undefined : await entityNamed(t, template.entityName ?? '');
    const found = suggestCategory({
      ...suggest,
      type: template.type,
      description: template.description,
      entityName: template.entityName ?? '',
      entityId: entity?.id,
      entityStats: entity?.value.categoryStats,
    });

    const months = await Promise.all(
      dates.map(async (date) => {
        const key = `rec-${id}-${monthOf(date)}`;
        const tx = doc(inFinance('transactions'), key);
        const receipt = doc(inFinance('writes'), key);
        const stored = await Promise.all([t.get(receipt), t.get(tx)]);
        return { date, tx, receipt, exists: stored.some((snapshot) => snapshot.exists()) };
      }),
    );
    const missing = months.filter(({ exists }) => !exists);
    for (const { date, tx, receipt } of missing) {
      const next = FinanceTransactionSchema.parse(occurrence({ id, value: before }, date, { method: paidWith, entityId: entity?.id, category: found }));
      t.set(tx, { ...next, deletedAt: null, ...created() });
      t.set(receipt, { at: serverTimestamp() });
    }
    update(t, id, before, dates.reduce((value, date) => advance(value, monthOf(date)), before));
    return missing.length;
  });
