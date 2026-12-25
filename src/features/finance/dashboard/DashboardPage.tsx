import { createLazyRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { cn } from '../../../components/cn.ts';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Section } from '../../../components/Section.tsx';
import type { FinanceAccount, FinanceCategory, FinanceMonthSummary } from '../../../contracts/index.ts';
import { formatCents, formatMonth, monthName } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { compareMonth, expenseCategories, figuresOf, savings, savingsRatePct, type CategoryAmount } from '../../../domain/finance/month.ts';
import { billsOf, isUsageHigh } from '../../../domain/finance/statements.ts';
import { UNCATEGORIZED } from '../../../domain/finance/transactions.ts';
import { dateIn, daysInMonth, monthOf, monthsUntil, yearUntil } from '../../../domain/shared/dates.ts';
import { ratio, sum } from '../../../domain/shared/money.ts';
import type { Doc, Docs } from '../data/documents.ts';
import { accounts, cardStatements, categories, summaries, summaryKey, thirdParties } from '../data/finance.ts';
import { MonthPicker } from '../MonthPicker.tsx';
import { transactionsHref } from '../search.ts';
import {
  ACCOUNT_LABELS,
  billText,
  comparedAmount,
  comparedPoints,
  comparedSince,
  GROUP_LABELS,
  InvalidNotice,
  thirdPartyBalance,
  UNCATEGORIZED_LABEL,
} from '../texts.tsx';
import { YearCharts } from './YearCharts.tsx';

export const Route = createLazyRoute('/finance/')({ component: DashboardPage });

const LAST_STATEMENTS = 4;

/** Finance dashboard (RF-FIN-39…41): only summaries, statements and balances, never the transactions. */
function DashboardPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = useToday();
  const current = monthOf(today);
  const month = search.mes ?? current;
  const months = monthsUntil(month, 12);
  const { data, failed } = useLive(summaries(summaryKey(months[0] ?? month, month)));
  const all = useLive(accounts);
  const parts = [all, useLive(categories), useLive(cardStatements), useLive(thirdParties)];
  const invalid = sum(parts.map((part) => part.data?.invalid ?? 0)) + (data?.invalid ?? 0);
  const isEmpty = all.data?.list.length === 0;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Painel</h1>
        <MonthPicker month={month} current={current} onChange={(mes) => void navigate({ search: { ...search, mes }, replace: true })} />
      </header>
      {(failed || parts.some((part) => part.failed)) && (
        <p role="alert" className="text-destructive text-sm">
          Não foi possível ler todos os dados. Verifique a ligação e volte a abrir a página.
        </p>
      )}
      <InvalidNotice count={invalid} />
      {isEmpty ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
          Ainda não há contas. Comece a configuração na app do telemóvel.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-4">
          {data ? (
            <>
              <MonthFiguresRow today={today} month={month} data={data} />
              <YearCharts points={months.map((m) => ({ month: m, figures: figuresOf(data.find(m)) }))} />
              <Spending
                months={search.ver === 'ano' ? yearUntil(month) : [month]}
                isYear={search.ver === 'ano'}
                data={data}
                onYear={(isYear) => void navigate({ search: { ...search, ver: isYear ? 'ano' : undefined }, replace: true })}
              />
            </>
          ) : (
            !failed && <p className="text-muted-foreground text-sm lg:col-span-4">A carregar…</p>
          )}
          {all.data && <Accounts all={all.data} month={current} />}
          {all.data && <Cards all={all.data} today={today} />}
          <ThirdParties />
        </div>
      )}
    </div>
  );
}

/** The month in progress against the same day of the previous one; a past month against the whole previous one. */
function MonthFiguresRow({ today, month, data }: { today: string; month: string; data: Docs<FinanceMonthSummary> }) {
  const at = month === monthOf(today) ? today : dateIn(month, daysInMonth(month));
  const before = monthsUntil(month, 2)[0] ?? month;
  const comparison = compareMonth(at, data.find(month), data.find(before));
  const { current, previous } = comparison;
  const since = comparedSince(comparison);
  const none = `Sem comparação com ${monthName(before)}`;
  const rate = savingsRatePct(current);
  const previousRate = previous && savingsRatePct(previous);
  const change = (key: 'income' | 'expense' | 'activity') => (previous ? comparedAmount(current[key] - previous[key], since) : none);
  const summary = data.find(month);
  const roundUps = sum(data.list.map(({ value }) => value.roundUpCents));
  const hasActivity = Boolean(summary && (summary.activityInCents !== 0 || summary.activityOutCents !== 0)) || Boolean(previous?.activity);
  return (
    <dl className="grid grid-cols-2 gap-3 lg:col-span-4 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
      <Figure label="Rendimentos" value={formatCents(current.income)} detail={change('income')} href={transactionsHref({ mes: month, tipo: 'income' })} />
      <Figure label="Gastos" value={formatCents(current.expense)} detail={change('expense')} href={transactionsHref({ mes: month, tipo: 'expense' })} />
      <Figure
        label="Taxa de poupança"
        value={rate === null ? '—' : `${rate} %`}
        detail={`Poupança ${formatCents(savings(current))}${rate === null || typeof previousRate !== 'number' ? '' : ` · ${comparedPoints(rate - previousRate, since).toLowerCase()}`}`}
        href={transactionsHref({ mes: month })}
      />
      {hasActivity && (
        <Figure label="Atividades" value={formatCents(current.activity)} detail={change('activity')} href={transactionsHref({ mes: month, tipo: 'activity' })} />
      )}
      {roundUps !== 0 && (
        <Figure
          label="Round Up"
          value={formatCents(summary?.roundUpCents ?? 0)}
          detail={`${formatCents(roundUps)} em 12 meses`}
          href={transactionsHref({ mes: month, roundup: 'sim' })}
        />
      )}
    </dl>
  );
}

function Figure({ label, value, detail, href }: { label: string; value: string; detail: string; href: string }) {
  return (
    <div className="bg-card hover:bg-accent focus-within:ring-ring/50 relative rounded-lg border p-3 sm:p-4 focus-within:ring-[3px]">
      <dt className="text-muted-foreground text-sm">
        <HrefLink href={href} className="outline-none after:absolute after:inset-0">
          {label}
        </HrefLink>
      </dt>
      <dd>
        <span className="block text-xl font-semibold tracking-tight sm:text-2xl">{value}</span>
        <span className="text-muted-foreground block text-xs">{detail}</span>
      </dd>
    </div>
  );
}

/** Spending by group and category, of the month or of the year up to it. */
function Spending({
  months,
  isYear,
  data,
  onYear,
}: {
  months: string[];
  isYear: boolean;
  data: Docs<FinanceMonthSummary>;
  onYear: (isYear: boolean) => void;
}) {
  const { data: all } = useLive(categories);
  const month = months.at(-1) ?? '';
  const picked = months.map((m) => data.find(m));
  const total = sum(picked.map((summary) => summary?.expenseCents ?? 0));
  const amounts = all && expenseCategories(picked, (id) => all.find(id)?.kind === 'expense');
  const groups = amounts && groupsOf(amounts, all);
  const highest = Math.max(1, ...(amounts ?? []).map(({ cents }) => cents));
  const href = (categoryId: string | null) =>
    transactionsHref({ mes: month, de: isYear ? months[0] : undefined, tipo: 'expense', categoria: categoryId ?? UNCATEGORIZED });
  return (
    <Section
      title={`Gastos por categoria · ${isYear ? `${month.slice(0, 4)}, até ${monthName(month)}` : formatMonth(month)}`}
      className="lg:col-span-2 lg:row-span-2"
      action={
        <div role="group" aria-label="Período" className="flex rounded-md border p-0.5 text-xs font-medium">
          {([false, true] as const).map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={isYear === value}
              onClick={() => onYear(value)}
              className="text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground focus-visible:ring-ring/50 rounded px-3 py-1 outline-none focus-visible:ring-[3px]"
            >
              {value ? 'Ano' : 'Mês'}
            </button>
          ))}
        </div>
      }
    >
      {!groups ? (
        <p className="text-muted-foreground text-sm">A carregar…</p>
      ) : groups.length === 0 ? (
        <p className="text-muted-foreground text-sm">Sem gastos.</p>
      ) : (
        groups.map(({ label, cents, items }) => (
          <div key={label}>
            <h3 className="flex justify-between gap-4 border-b pb-1 text-sm font-medium">
              <span>{label}</span>
              <span className="tabular-nums">
                {formatCents(cents)}
                {total > 0 && <span className="text-muted-foreground font-normal"> · {ratio(cents, 100, total)} %</span>}
              </span>
            </h3>
            <ul>
              {items.map(({ categoryId, cents: amount }) => (
                <li key={categoryId ?? UNCATEGORIZED}>
                  <HrefLink
                    href={href(categoryId)}
                    className="hover:bg-accent focus-visible:ring-ring/50 -mx-2 block rounded-md px-2 py-1.5 outline-none focus-visible:ring-[3px]"
                  >
                    <span className="flex justify-between gap-4 text-sm">
                      <span className="min-w-0 truncate">{categoryId === null ? UNCATEGORIZED_LABEL : all?.find(categoryId)?.name}</span>
                      <span className="tabular-nums">{formatCents(amount)}</span>
                    </span>
                    <span aria-hidden className="bg-muted mt-1 block h-1.5 overflow-hidden rounded-full">
                      <span className="bg-series-1 block h-full rounded-full" style={{ width: `${(amount / highest) * 100}%` }} />
                    </span>
                  </HrefLink>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </Section>
  );
}

type Group = { label: string; cents: number; items: CategoryAmount[] };

/** The highest group first; "Por categorizar" is one of its own. */
function groupsOf(amounts: readonly CategoryAmount[], all: Docs<FinanceCategory>): Group[] {
  const byLabel = Map.groupBy(amounts, ({ categoryId }) => {
    const group = all.find(categoryId ?? undefined)?.group;
    return group ? GROUP_LABELS[group] : UNCATEGORIZED_LABEL;
  });
  return [...byLabel]
    .map(([label, items]) => ({ label, items, cents: sum(items.map(({ cents }) => cents)) }))
    .sort((a, b) => b.cents - a.cents);
}

function List({ children }: { children: ReactNode }) {
  return <ul className="divide-y text-sm">{children}</ul>;
}

const line = 'hover:bg-accent focus-visible:ring-ring/50 -mx-2 flex justify-between gap-4 rounded-md px-2 py-2 outline-none focus-visible:ring-[3px]';

function Accounts({ all, month }: { all: Docs<FinanceAccount>; month: string }) {
  const list = all.list.filter(({ value }) => !value.archived && !value.creditCard);
  if (list.length === 0) return null;
  return (
    <Section title="Saldos" className="lg:col-span-2">
      <List>
        {list.map(({ id, value }) => (
          <li key={id}>
            <HrefLink href={transactionsHref({ mes: month, conta: id })} className={line}>
              <span className="min-w-0">
                <span className="block truncate">{value.name}</span>
                <span className="text-muted-foreground block text-xs">{ACCOUNT_LABELS[value.type]}</span>
              </span>
              <span className="font-medium whitespace-nowrap tabular-nums">{formatCents(value.balanceCents)}</span>
            </HrefLink>
          </li>
        ))}
      </List>
    </Section>
  );
}

function Cards({ all, today }: { all: Docs<FinanceAccount>; today: string }) {
  const { data: statements } = useLive(cardStatements);
  const cards = all.list.flatMap(({ id, value }: Doc<FinanceAccount>) =>
    value.creditCard && !value.archived ? [{ id, value, card: value.creditCard }] : [],
  );
  return cards.map(({ id, value, card }) => {
    const bills = statements ? billsOf(id, card.paymentDay, statements.list, today).slice(-LAST_STATEMENTS).reverse() : [];
    const isHigh = isUsageHigh(value.balanceCents, card.limitCents);
    return (
      <Section
        key={id}
        title={value.name}
        className="lg:col-span-2"
        action={
          <HrefLink href={transactionsHref({ mes: monthOf(today), conta: id })} className="text-sm underline-offset-4 hover:underline">
            Movimentos
          </HrefLink>
        }
      >
        <p className="text-sm">
          Em dívida <strong className="font-semibold">{formatCents(Math.max(-value.balanceCents, 0))}</strong> · Disponível{' '}
          {formatCents(card.limitCents + value.balanceCents)} de {formatCents(card.limitCents)}
        </p>
        {isHigh && <p className="text-destructive text-sm font-medium">Mais de 80% do limite usado.</p>}
        {statements && bills.length === 0 && <p className="text-muted-foreground text-sm">Ainda sem extratos.</p>}
        <List>
          {bills.map((bill) => (
            <li key={bill.id}>
              <HrefLink href={transactionsHref({ extrato: bill.id })} className={line}>
                <span className="min-w-0">
                  <span className="block">{formatMonth(bill.statement.accountingMonth)}</span>
                  <span className={cn('block text-xs', bill.status === 'closed' ? 'text-destructive font-medium' : 'text-muted-foreground')}>
                    {billText(bill, today)}
                  </span>
                </span>
                <span className="text-right whitespace-nowrap tabular-nums">
                  <span className="block font-medium">{formatCents(bill.statement.totalCents)}</span>
                  {bill.due > 0 && bill.due !== bill.statement.totalCents && (
                    <span className="text-muted-foreground block text-xs">falta {formatCents(bill.due)}</span>
                  )}
                </span>
              </HrefLink>
            </li>
          ))}
        </List>
      </Section>
    );
  });
}

function ThirdParties() {
  const { data } = useLive(thirdParties);
  const people = data?.list.filter(({ value }) => !value.archived && value.balanceCents !== 0) ?? [];
  if (people.length === 0) return null;
  return (
    <Section title="Contas por acertar" className="lg:col-span-2">
      <List>
        {people.map(({ id, value }) => (
          <li key={id}>
            <HrefLink href={transactionsHref({ pessoa: id })} className={line}>
              <span className="min-w-0 truncate">{value.name}</span>
              <span className="font-medium whitespace-nowrap">{thirdPartyBalance(value.balanceCents)}</span>
            </HrefLink>
          </li>
        ))}
      </List>
    </Section>
  );
}
