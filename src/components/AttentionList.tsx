import { ChevronRight, CircleCheck } from 'lucide-react';
import { cn } from './cn.ts';
import { HrefLink } from './HrefLink.tsx';

/** Something that needs the owner (RF-HUB-41). No names of clients or visitors. */
export type AttentionItem = {
  id: string;
  module: 'finance' | 'tech' | 'test' | 'site' | 'system';
  title: string;
  detail: string;
  amount?: string | undefined;
  /** The list where it is explained. */
  href: string;
  /** Most urgent first. */
  urgency: 'late' | 'now' | 'soon';
  /** Order inside the same urgency, YYYY-MM-DD; without a date, after the others. */
  date?: string | undefined;
};

const RANK = { late: 0, now: 1, soon: 2 } as const;
const MODULE = { finance: 'Finance', tech: 'Tech', test: 'Test', site: 'Site', system: 'Sistema' } as const;

const NO_DATE = '9999';
const byUrgency = (a: AttentionItem, b: AttentionItem) =>
  RANK[a.urgency] - RANK[b.urgency] || (a.date ?? NO_DATE).localeCompare(b.date ?? NO_DATE) || a.title.localeCompare(b.title, 'pt');

export function AttentionList({ items, isLoading }: { items: readonly AttentionItem[]; isLoading: boolean }) {
  if (items.length === 0) {
    return isLoading ? (
      <p className="text-muted-foreground text-sm">A carregar…</p>
    ) : (
      <p className="flex items-center gap-2 text-sm">
        <CircleCheck aria-hidden className="text-muted-foreground size-5" />
        Nada pendente
      </p>
    );
  }
  return (
    <ul className="-mx-2 divide-y">
      {[...items].sort(byUrgency).map((item) => (
        <li key={item.id} data-module={item.module}>
          <HrefLink
            href={item.href}
            className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-3 rounded-md px-2 py-2.5 outline-none focus-visible:ring-[3px]"
          >
            <span aria-hidden className="bg-module h-8 w-1 shrink-0 rounded-full" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium break-words">
                <span className="text-module">{MODULE[item.module]}</span> · {item.title}
              </span>
              <span className={cn('block text-xs', item.urgency === 'late' ? 'text-destructive font-medium' : 'text-muted-foreground')}>
                {item.detail}
              </span>
            </span>
            {item.amount && <span className="text-sm font-medium whitespace-nowrap tabular-nums">{item.amount}</span>}
            <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
          </HrefLink>
        </li>
      ))}
    </ul>
  );
}
