// What the pages of the recurring transactions, "Hoje" and the creation of the months share (RF-FIN-18).
import type { FinanceRecurring } from '../../../contracts/index.ts';
import { formatCents, formatDate, formatMonth } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { hasEnded, remaining } from '../../../domain/finance/recurring.ts';
import { needsReview } from '../../../domain/finance/recurringTemplate.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { accounts, categories, paymentMethods, recurring, thirdParties } from '../data/finance.ts';
import { signedAmount } from '../transactions/amount.ts';

export type RecurringDoc = Doc<FinanceRecurring>;

export const recurringName = ({ template }: FinanceRecurring) => template.entityName ?? template.description;

export const recurringAmount = ({ variableAmount, template }: FinanceRecurring) => (variableAmount ? 'valor varia' : signedAmount(template));

/** Only the size, for a list where every line is something to pay or to receive. */
export const plainAmount = ({ variableAmount, template }: FinanceRecurring) => (variableAmount ? 'valor varia' : formatCents(template.amountCents));

export const leftText = (left: number) => (left === 1 ? 'falta 1' : `faltam ${left}`);

/** "próximo 01/01/2027 · faltam 5", or why there is no next one. A late one waits for a review or for a connection. */
export function whenText(value: FinanceRecurring, today: string): string {
  if (!value.active) return hasEnded(value) && value.endMonth ? `Terminou em ${formatMonth(value.endMonth)}` : 'Parado';
  const left = remaining(value.nextDueDate, value.endMonth);
  const isLate = value.nextDueDate < today;
  return [`${isLate ? 'por criar desde' : 'próximo'} ${formatDate(value.nextDueDate)}`, left !== undefined && leftText(left)].filter(Boolean).join(' · ');
}

/** The ones that repeat, apart from the ones that cannot. Undefined until everything they use is known. */
export function useReview() {
  const all = useLive(recurring);
  const live = [useLive(accounts), useLive(paymentMethods), useLive(categories), useLive(thirdParties)] as const;
  const [a, methods, c, people] = live;
  const failed = all.failed || live.some((store) => store.failed);
  if (!all.data || !a.data || !methods.data || !c.data || !people.data) return { recurring: all.data, toReview: undefined, failed };
  const setup = { account: a.data.find, method: methods.data.find, category: c.data.find, thirdParty: people.data.find };
  return {
    recurring: all.data,
    toReview: new Set(all.data.list.filter(({ value }) => value.active && needsReview(value, setup)).map(({ id }) => id)),
    failed,
  };
}
