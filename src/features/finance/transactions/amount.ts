import type { FinanceTransaction } from '../../../contracts/index.ts';
import { formatCents } from '../../../core/i18n/format.ts';

type Moved = Pick<FinanceTransaction, 'type' | 'direction'>;

/** −1 when the money left the account; a transfer between own accounts has no sign. */
export function signOf({ type, direction }: Moved): 1 | -1 {
  return type === 'transfer' || type === 'income' || (type !== 'expense' && direction === 'in') ? 1 : -1;
}

/** The sign says what happened to the account; a transfer between own accounts has none. */
export function signedAmount(tx: Moved & Pick<FinanceTransaction, 'amountCents'>): string {
  const isIn = tx.type !== 'transfer' && signOf(tx) === 1;
  return isIn ? `+${formatCents(tx.amountCents)}` : formatCents(signOf(tx) * tx.amountCents);
}
