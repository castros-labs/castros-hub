// castros-finance docs/04-domain/round-up.md; finance-round-up.json.
import type { FinanceRoundUp, FinanceTransactionType } from '../../contracts/index.ts';

type Terms = Pick<FinanceRoundUp, 'enabled' | 'stepCents' | 'multiplier'>;

/** What is missing to the next step, times the multiplier. Expenses only. */
export function roundUpOf(amountCents: number, type: FinanceTransactionType, terms: Terms | undefined, skipped = false): number {
  if (type !== 'expense' || !terms?.enabled || skipped) return 0;
  const rest = amountCents % terms.stepCents;
  return rest === 0 ? 0 : (terms.stepCents - rest) * terms.multiplier;
}
