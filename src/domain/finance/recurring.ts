// Months of a recurring transaction (RF-FIN-18; finance-recurring.json). The Hub only shows them: the app creates them.
import type { FinanceRecurring } from '../../contracts/index.ts';
import { addMonths, dateIn, monthOf } from '../shared/dates.ts';

/** Dates that need a transaction, up to `until`. */
export function datesUntil(
  recurring: Pick<FinanceRecurring, 'active' | 'nextDueDate' | 'dayOfMonth' | 'endMonth'>,
  until: string,
): string[] {
  const dates: string[] = [];
  if (!recurring.active) return dates;
  for (let month = monthOf(recurring.nextDueDate); ; month = addMonths(month, 1)) {
    const date = dateIn(month, recurring.dayOfMonth);
    if (date > until || (recurring.endMonth !== undefined && month > recurring.endMonth)) return dates;
    dates.push(date);
  }
}
