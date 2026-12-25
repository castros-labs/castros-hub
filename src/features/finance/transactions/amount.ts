import type { FinanceTransaction } from '../../../contracts/index.ts';
import { formatCents } from '../../../core/i18n/format.ts';

/** The sign says what happened to the account; a transfer between own accounts has none. */
export function signedAmount({ type, direction, amountCents }: Pick<FinanceTransaction, 'type' | 'direction' | 'amountCents'>): string {
  if (type === 'transfer') return formatCents(amountCents);
  const isIn = type === 'income' || (type !== 'expense' && direction === 'in');
  return isIn ? `+${formatCents(amountCents)}` : formatCents(-amountCents);
}
