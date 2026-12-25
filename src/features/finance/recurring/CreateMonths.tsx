// Creates the pending transactions of the months that are due (RF-FIN-18), whatever page is open: with only the Hub in
// use, the rent has to appear too. The app does the same when it opens.
import { useEffect, useState } from 'react';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { datesUntil } from '../../../domain/finance/recurring.ts';
import { categories, categoryRules, recurring } from '../data/finance.ts';
import { createMonths } from '../data/recurringWrites.ts';
import { useReview, type RecurringDoc } from './recurring.ts';

const FIRST_RETRY_MS = 60_000;
const LAST_RETRY_MS = 30 * 60_000;

/** Being created. Outside the component: the page can open again before they end. */
const running = new Set<string>();

/** Nothing on the screen. What it does not need is only read when a month is due. */
export function CreateMonths() {
  const online = useOnline();
  const today = useToday();
  const { data } = useLive(recurring);
  const due = data?.list.filter(({ value }) => datesUntil(value, today).length > 0) ?? [];
  return online && due.length > 0 ? <Creator due={due} today={today} /> : null;
}

function Creator({ due, today }: { due: readonly RecurringDoc[]; today: string }) {
  const { toReview } = useReview();
  const { data: rules } = useLive(categoryRules);
  const { data: all } = useLive(categories);
  const [failures, setFailures] = useState(0);
  // The server decides what is created. This only says when it is worth asking again: something is different here.
  const ids = toReview && due.filter(({ id }) => !toReview.has(id)).map(({ id, value }) => `${id}/${value.nextDueDate}`);
  const key = ids?.join(' ');

  useEffect(() => {
    if (!key || !rules || !all) return;
    let isCurrent = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const kindOf = (id: string | undefined) => {
      const category = all.find(id);
      return category?.archived === false ? category.kind : undefined;
    };
    const create = async () => {
      let hasFailed = false;
      for (const item of key.split(' ')) {
        const id = item.slice(0, item.lastIndexOf('/'));
        if (!isCurrent) return;
        if (running.has(id)) continue;
        running.add(id);
        try {
          await createMonths(id, { rules: rules.list, kindOf });
        } catch {
          hasFailed = true;
        }
        running.delete(id);
      }
      if (hasFailed && isCurrent) timer = setTimeout(() => setFailures((count) => count + 1), Math.min(FIRST_RETRY_MS * 2 ** failures, LAST_RETRY_MS));
    };
    void create();
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [key, today, rules, all, failures]);

  return null;
}
