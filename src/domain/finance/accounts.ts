import type { FinanceAccount } from '../../contracts/index.ts';
import { sum } from '../shared/money.ts';

/** "Disponível": what can be spent today. Savings, investments and card debt are left out. */
export function availableBalance(accounts: readonly FinanceAccount[]): number {
  return sum(accounts.filter((a) => !a.archived && (a.type === 'cash' || a.type === 'checking')).map((a) => a.balanceCents));
}
