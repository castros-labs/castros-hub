import { useLive } from '../../../core/live.ts';
import type { Books } from '../../../domain/tech/profit.ts';
import { claims, expenses, workOrders } from '../data/tech.ts';

/** What the accounts are made of. Undefined until all of it is here: half of it would show a wrong profit. */
export function useBooks(): { books: Books | undefined; failed: boolean; invalid: number } {
  const orders = useLive(workOrders);
  const spent = useLive(expenses);
  const claimed = useLive(claims);
  const parts = [orders, spent, claimed];
  return {
    books:
      orders.data && spent.data && claimed.data
        ? { orders: orders.data.list, expenses: spent.data.list.map(({ value }) => value), claims: claimed.data.list }
        : undefined,
    failed: parts.some((part) => part.failed),
    invalid: parts.reduce((total, part) => total + (part.data?.invalid ?? 0), 0),
  };
}
