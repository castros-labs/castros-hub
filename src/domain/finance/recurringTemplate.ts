// What a recurring transaction repeats: from what the owner typed to the pending transaction of each month
// (RF-FIN-18). The app has the same rules in lib/application/recurring/recurring_actions.dart.
import type {
  FinanceAccount,
  FinanceCategory,
  FinancePaymentMethod,
  FinanceRecurring,
  FinanceRecurringTemplate,
  FinanceThirdParty,
  FinanceTransaction,
} from '../../contracts/index.ts';
import { dateIn, monthOf } from '../shared/dates.ts';
import type { Categorization } from './categorize.ts';
import { compact, LedgerError, record, type Draft, type Find, type LedgerSetup } from './record.ts';
import { earliest, firstDue, hasEnded, remaining } from './recurring.ts';
import { partOf, shareOf } from './share.ts';

/** When it repeats. `start` is the month of the next one. */
export type RecurringSchedule = { day: number; variableAmount: boolean; start: string; end?: string | undefined };

/** The draft goes through the same checks as a transaction made today. `before` is the template that is changed. */
export function templateOf(draft: Draft, setup: LedgerSetup, before?: FinanceRecurringTemplate): FinanceRecurringTemplate {
  const { tx, newEntity } = record(draft, setup, { known: before });
  if (tx.type !== 'expense' && tx.type !== 'income' && tx.type !== 'transfer') throw new LedgerError('readOnly');
  return compact({
    type: tx.type,
    description: tx.description,
    // A new merchant is created with the first transaction, not before.
    entityId: newEntity ? undefined : tx.entityId,
    entityName: tx.entityName,
    categoryId: tx.categoryId,
    categorySource: tx.categorySource,
    amountCents: tx.amountCents,
    accountId: tx.accountId,
    paymentMethodId: tx.paymentMethodId,
    toAccountId: tx.toAccountId,
    skipRoundUp: draft.skipRoundUp && tx.type === 'expense' ? true : undefined,
    thirdParty: tx.thirdParty,
    notes: tx.notes,
  });
}

/**
 * The document to store. `after` is the month of the transaction it was copied from: that month is not repeated.
 * Changing one never touches the months that exist already.
 */
export function recurringOf(
  draft: Draft,
  schedule: RecurringSchedule,
  setup: LedgerSetup,
  { before, after }: { before?: FinanceRecurring | undefined; after?: string | undefined } = {},
): FinanceRecurring {
  const template = templateOf(draft, setup, before?.template);
  const first = earliest(schedule.day, setup.today, before, after);
  const chosen = dateIn(schedule.start, schedule.day);
  const nextDueDate = chosen < first ? first : chosen;
  if (remaining(nextDueDate, schedule.end) === 0) throw new LedgerError('recurringEnded');
  return compact({
    template,
    dayOfMonth: schedule.day,
    variableAmount: schedule.variableAmount,
    nextDueDate,
    lastGeneratedMonth: before?.lastGeneratedMonth,
    endMonth: schedule.end,
    // One that ended starts again with a later last month; one the owner stopped stays stopped.
    active: !before || before.active || hasEnded(before),
    schemaVersion: 1,
  });
}

/** Starting again never creates the months in which it was stopped. */
export function restarted(recurring: FinanceRecurring, today: string): FinanceRecurring {
  const nextDueDate = firstDue(recurring.dayOfMonth, today, recurring.lastGeneratedMonth);
  if (remaining(nextDueDate, recurring.endMonth) === 0) throw new LedgerError('recurringEnded');
  return { ...recurring, active: true, nextDueDate };
}

/** The documents a template names. */
export type TemplateSetup = {
  account: Find<FinanceAccount>;
  method: Find<FinancePaymentMethod>;
  category: Find<FinanceCategory>;
  thirdParty: Find<FinanceThirdParty>;
};

/**
 * "Por rever": something it uses was archived or deleted. Nothing is created until the owner chooses another; the
 * months wait, they are not lost.
 */
export function needsReview({ template }: FinanceRecurring, setup: TemplateSetup): boolean {
  const hasAccount = (id: string | undefined) => setup.account(id)?.archived === false;
  const method = setup.method(template.paymentMethodId);
  const isReady =
    template.type === 'expense'
      ? method?.archived === false && hasAccount(method.accountId)
      : hasAccount(template.accountId) && (template.type !== 'transfer' || hasAccount(template.toAccountId));
  const personId = template.thirdParty?.thirdPartyId;
  return (
    !isReady ||
    (personId !== undefined && setup.thirdParty(personId)?.archived !== false) ||
    (template.categoryId !== undefined && !setup.category(template.categoryId))
  );
}

/**
 * The transaction of `date`, waiting for the owner. Statement, card payment and Round Up are decided when it is
 * confirmed; of the Round Up it only says that it was not wanted. `entityId` and `category` are for a template that
 * has none: it learns them like any other transaction.
 */
export function occurrence(
  { id, value: { template } }: { id: string; value: FinanceRecurring },
  date: string,
  { method, entityId, category }: { method: FinancePaymentMethod | undefined; entityId?: string | undefined; category?: Categorization | undefined },
): FinanceTransaction {
  const share = template.thirdParty;
  const found = template.categoryId === undefined && template.type !== 'transfer' ? category : undefined;
  return compact({
    type: template.type,
    status: 'pending',
    transactionDate: date,
    accountingMonth: monthOf(date),
    description: template.description,
    entityId: template.entityId ?? entityId,
    entityName: template.entityName,
    categoryId: found ? found.categoryId : template.categoryId,
    categorySource: found ? found.source : template.categorySource,
    amountCents: template.amountCents,
    accountId: method?.accountId ?? template.accountId,
    paymentMethodId: template.paymentMethodId,
    toAccountId: template.toAccountId,
    roundUp:
      template.skipRoundUp && method?.roundUp
        ? { cents: 0, skipped: true, portfolioId: method.roundUp.destinationPortfolioId }
        : undefined,
    // The amount of a variable one changes after the part was calculated.
    thirdParty: share && (shareOf(partOf(share), template.amountCents) ?? share),
    recurringId: id,
    notes: template.notes,
    schemaVersion: 1,
  });
}
