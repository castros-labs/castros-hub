import { createLazyRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { cn } from '../../../components/cn.ts';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Empty, InvalidNotice } from '../../../components/states.tsx';
import type { TechOverheadExpense } from '../../../contracts/index.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { useToday } from '../../../core/today.ts';
import { monthOf } from '../../../domain/shared/dates.ts';
import { isIn, profitIn, type Books, type ProfitEntry } from '../../../domain/tech/profit.ts';
import { deviceName, numberOf } from '../../../domain/tech/workOrders.ts';
import { useMore } from '../hooks.ts';
import { BackLink, More, selectClass, Waiting } from '../parts.tsx';
import { ACCOUNT_LINES, dashboardHref, orderHref, type AccountLine } from '../search.ts';
import { LINE_LABELS } from '../texts.tsx';
import { amountIn, amountOf } from './accounts.ts';
import { useBooks } from './books.ts';
import { PeriodPicker } from './PeriodPicker.tsx';

export const Route = createLazyRoute('/tech/painel/contas')({ component: AccountsPage });

type Row = { id: string; on: string; title: string; detail: string; amount: number; href?: string };

const ENTRY_TEXTS: Record<ProfitEntry['kind'], string> = {
  delivered: 'Entregue',
  warranty: 'Custos de garantia',
  cancelled: 'Cancelada',
  claim: 'Reclamação ao fornecedor',
};

function entryRow(entry: ProfitEntry, amount: number): Row {
  const { kind, order, orderId, claimId, on } = entry;
  const text = kind === 'claim' ? (amount > 0 ? 'Reembolso do fornecedor' : 'Portes de uma reclamação') : ENTRY_TEXTS[kind];
  return {
    id: [kind, claimId ?? orderId, on, amount].join(' '),
    on,
    title: order ? `${numberOf(order)} · ${deviceName(order.deviceSnapshot)}` : 'Reparação eliminada',
    detail: text,
    amount,
    ...(order && { href: orderHref(orderId) }),
  };
}

const expenseRow = ({ kind, description, store, spentOn, totalCents }: TechOverheadExpense, i: number): Row => ({
  id: `expense ${i}`,
  on: spentOn,
  title: description,
  detail: [kind === 'tool' ? 'Ferramenta' : 'Consumível', store].filter(Boolean).join(' · '),
  amount: 0 - totalCents,
});

/** What a number of the accounts is made of: the rows always add up to it. */
function AccountsPage() {
  const today = useToday();
  const { em: of = monthOf(today), linha } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { books, failed, invalid } = useBooks();
  const change = (em: string, line: AccountLine | undefined) => void navigate({ search: { em, linha: line }, replace: true });
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <BackLink href={dashboardHref({ em: of })}>Painel</BackLink>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{linha ? LINE_LABELS[linha] : 'Lucro'}</h1>
        <PeriodPicker of={of} today={today} onChange={(em) => change(em, linha)} />
      </header>
      <select
        aria-label="Mostrar"
        value={linha ?? ''}
        onChange={(e) => change(of, ACCOUNT_LINES.find((line) => line === e.target.value))}
        className={cn(selectClass, 'max-w-full')}
      >
        <option value="">Lucro: tudo o que conta</option>
        {ACCOUNT_LINES.map((line) => (
          <option key={line} value={line}>
            {LINE_LABELS[line]}
          </option>
        ))}
      </select>
      <InvalidNotice count={invalid} />
      {books ? <Rows key={`${of}${linha}`} books={books} of={of} line={linha} /> : <Waiting failed={failed} />}
    </div>
  );
}

function Rows({ books, of, line }: { books: Books; of: string; line: AccountLine | undefined }): ReactNode {
  const { limit, more } = useMore();
  const profit = profitIn(books, { of });
  const rows = profit.entries.flatMap((entry) => {
    const amount = amountIn(line, entry);
    return amount === undefined ? [] : [entryRow(entry, amount)];
  });
  if (line === undefined || line === 'overhead') {
    rows.push(...books.expenses.filter(({ spentOn }) => isIn({ of }, spentOn)).map(expenseRow));
    rows.sort((a, b) => b.on.localeCompare(a.on));
  }
  return (
    <>
      <p role="status" className="text-lg font-semibold tabular-nums">
        {formatCents(line ? amountOf(line, profit) : profit.total)}
      </p>
      {rows.length === 0 ? (
        <Empty>Nada neste período.</Empty>
      ) : (
        <ul className="bg-card divide-y rounded-lg border">
          {rows.slice(0, limit).map(({ id, on, title, detail, amount, href }) => (
            <li key={id} className="relative flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="block font-medium break-words">
                  {href ? (
                    <HrefLink href={href} className="focus-visible:after:ring-ring/50 outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px]">
                      {title}
                    </HrefLink>
                  ) : (
                    title
                  )}
                </span>
                <span className="text-muted-foreground block text-xs">
                  {detail} · {formatDate(on)}
                </span>
              </span>
              <span className="font-medium whitespace-nowrap tabular-nums">{formatCents(amount)}</span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > limit && <More left={rows.length - limit} onMore={more} />}
    </>
  );
}
