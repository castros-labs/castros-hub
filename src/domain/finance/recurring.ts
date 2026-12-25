// Months of a recurring transaction (RF-FIN-18; finance-recurring.json). The app has the same rules in
// lib/domain/recurring/recurring_rules.dart.
import type { FinanceRecurring } from '../../contracts/index.ts';
import { addMonths, dateIn, dayOf, monthOf, monthsBetween } from '../shared/dates.ts';

/** Every month has them, so a date never has to move. */
export const LAST_DAY = 28;

type Schedule = Pick<FinanceRecurring, 'active' | 'nextDueDate' | 'dayOfMonth' | 'endMonth' | 'lastGeneratedMonth'>;

const isOver = (month: string, endMonth: string | undefined) => endMonth !== undefined && month > endMonth;

/** First date on `day` that is not before `from` and whose month is after `after`, the last one that has a transaction. */
export function firstDue(day: number, from: string, after?: string): string {
  const month = dayOf(from) > day ? addMonths(monthOf(from), 1) : monthOf(from);
  return dateIn(after !== undefined && month <= after ? addMonths(after, 1) : month, day);
}

/**
 * First date that can be chosen when the owner creates or changes one. Months that are late (a deleted account kept
 * them from being created) stay while the day is the same.
 */
export function earliest(day: number, today: string, before?: Schedule, after?: string): string {
  const first = firstDue(day, today, before?.lastGeneratedMonth ?? after);
  return before?.active && before.dayOfMonth === day && before.nextDueDate < first ? before.nextDueDate : first;
}

/** Dates that need a transaction, up to `until`. */
export function datesUntil(recurring: Schedule, until: string): string[] {
  const dates: string[] = [];
  if (!recurring.active) return dates;
  for (let month = monthOf(recurring.nextDueDate); ; month = addMonths(month, 1)) {
    const date = dateIn(month, recurring.dayOfMonth);
    if (date > until || isOver(month, recurring.endMonth)) return dates;
    dates.push(date);
  }
}

/** After the transaction of `month` is created. It stops by itself after the last one. */
export function advance<T extends Schedule>(recurring: T, month: string): T {
  const next = addMonths(month, 1);
  return {
    ...recurring,
    lastGeneratedMonth: month,
    nextDueDate: dateIn(next, recurring.dayOfMonth),
    active: recurring.active && !isOver(next, recurring.endMonth),
  };
}

/** How many are left; undefined when there is no end. */
export function remaining(nextDueDate: string, endMonth: string | undefined): number | undefined {
  return endMonth === undefined ? undefined : Math.max(monthsBetween(monthOf(nextDueDate), endMonth) + 1, 0);
}

/** The last month went by, as opposed to stopped by the owner. */
export const hasEnded = (recurring: Schedule) => !recurring.active && isOver(monthOf(recurring.nextDueDate), recurring.endMonth);
