// Where a credit card transaction belongs (castros-finance docs/04-domain/credit-card-cycle.md; finance-accounting-month.json).
import type { FinanceCreditCard } from '../../contracts/index.ts';
import { addDays, addMonths, dateIn, dayOf, daysInMonth, monthOf } from '../shared/dates.ts';

export type CardPeriod = {
  closingMonth: string;
  /** Month of the reports: when the statement is paid. */
  accountingMonth: string;
  start: string;
  end: string;
};

type Terms = Pick<FinanceCreditCard, 'closingDay' | 'paymentDay'>;

const closingDate = (month: string, day: number) => dateIn(month, Math.min(day, daysInMonth(month)));

/** The statement that holds a purchase of `date`. */
export function cardPeriodOf(date: string, { closingDay, paymentDay }: Terms): CardPeriod {
  const month = monthOf(date);
  const closingMonth = dayOf(date) <= closingDay ? month : addMonths(month, 1);
  return {
    closingMonth,
    // Paid after the closing day of the same month, or in the month after.
    accountingMonth: paymentDay > closingDay ? closingMonth : addMonths(closingMonth, 1),
    start: addDays(closingDate(addMonths(closingMonth, -1), closingDay), 1),
    end: closingDate(closingMonth, closingDay),
  };
}

export const statementIdOf = (accountId: string, period: CardPeriod) => `${accountId}_${period.closingMonth}`;
