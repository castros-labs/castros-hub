import type { Profit, ProfitEntry } from '../../../domain/tech/profit.ts';
import type { AccountLine } from '../search.ts';

const COSTS = { parts: 'parts', shipping: 'shipping', warranty: 'warranty', cancelled: 'closedLoss', overhead: 'overhead' } as const;

/** What a line adds to the profit: a cost is negative. */
export const amountOf = (line: AccountLine, profit: Profit) => (line === 'revenue' ? profit.revenue : 0 - profit[COSTS[line]]);

/** What one entry has in a line. Undefined: it is not one of its rows. Together they add up to `amountOf`. */
export function amountIn(line: AccountLine | undefined, { kind, amount, made }: ProfitEntry): number | undefined {
  switch (line) {
    case undefined:
      return amount;
    case 'revenue':
      return made?.revenue;
    case 'parts':
      return made && made.parts !== 0 ? -made.parts : undefined;
    case 'shipping':
      return made && made.shipping !== 0 ? -made.shipping : undefined;
    case 'warranty':
      return kind === 'warranty' || kind === 'claim' ? amount : undefined;
    case 'cancelled':
      return kind === 'cancelled' ? amount : undefined;
    case 'overhead':
      return undefined;
  }
}
