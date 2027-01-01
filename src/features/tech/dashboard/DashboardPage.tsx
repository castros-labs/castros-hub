import { createLazyRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Figure } from '../../../components/Figure.tsx';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Section } from '../../../components/Section.tsx';
import { Empty, InvalidNotice } from '../../../components/states.tsx';
import { TechComparisonStatusSchema, TechReferralSourceSchema } from '../../../contracts/index.ts';
import { compared, comparedAmount, comparedSince } from '../../../core/i18n/compare.ts';
import { formatCents, monthName } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { dateIn, dateOfInstant, daysInMonth, monthOf, monthsUntil } from '../../../domain/shared/dates.ts';
import { ratio, sum } from '../../../domain/shared/money.ts';
import { counted } from '../../../domain/shared/text.ts';
import { hasFilter } from '../../../domain/tech/alerts.ts';
import { isOpenClaim } from '../../../domain/tech/claims.ts';
import { cameFrom, clientsBySource, referrersOf, wordOfMouthShare } from '../../../domain/tech/clients.ts';
import { averageRepairTenths, listOf, partsMargin, type List } from '../../../domain/tech/kpis.ts';
import { receivable } from '../../../domain/tech/payments.ts';
import { passesFilter } from '../../../domain/tech/priceBook.ts';
import { DEFAULT_PRICING } from '../../../domain/tech/pricing.ts';
import { compareProfit, profitIn, type Books, type Profit } from '../../../domain/tech/profit.ts';
import { COLUMN_ORDER } from '../../../domain/tech/workOrders.ts';
import { clients, priceBook, settings } from '../data/tech.ts';
import { useAlertDays } from '../hooks.ts';
import { Amount, Waiting } from '../parts.tsx';
import { ACCOUNT_LINES, accountsHref, benchHref, claimsHref, clientHref, clientsHref, pricesHref } from '../search.ts';
import { averageDays, CATEGORY_LABELS, COMPARISON_LABELS, DELETED_CLIENT, LINE_LABELS, percent, periodName, PRICE_FILTER_LABELS, SOURCE_LABELS, STATUS_LABELS } from '../texts.tsx';
import { amountOf } from './accounts.ts';
import { useBooks } from './books.ts';
import { PeriodPicker } from './PeriodPicker.tsx';
import { YearCharts } from './YearCharts.tsx';

export const Route = createLazyRoute('/tech/painel')({ component: DashboardPage });

/** Tech dashboard (RF-TECH-51, 52, 65, 89, 91). Every number opens the list behind it. */
function DashboardPage() {
  const today = useToday();
  const { em: of = monthOf(today) } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { books, failed, invalid } = useBooks();
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Painel</h1>
        <PeriodPicker of={of} today={today} onChange={(em) => void navigate({ search: { em }, replace: true })} />
      </header>
      <InvalidNotice count={invalid} />
      {!books ? (
        <Waiting failed={failed} />
      ) : books.orders.length === 0 && books.expenses.length === 0 ? (
        <Empty>Ainda não há reparações. São criadas na app Tech.</Empty>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-4">
          <Money books={books} of={of} today={today} />
          <Charts books={books} of={of} />
          <Costs profit={profitIn(books, { of })} of={of} />
          <Bench books={books} of={of} today={today} />
          <Quotes books={books} of={of} today={today} />
          <Referrals books={books} of={of} />
        </div>
      )}
    </div>
  );
}

function Money({ books, of, today }: { books: Books; of: string; today: string }) {
  const isYear = of.length === 4;
  const current = profitIn(books, { of });
  // The month in progress against the same day of the previous one; a past month against the whole previous one.
  const comparison = isYear ? undefined : compareProfit(books, of === monthOf(today) ? today : dateIn(of, daysInMonth(of)));
  const previous = comparison?.previous;
  const since = comparison ? comparedSince(comparison) : '';
  const none = comparison && !previous ? `Sem comparação com ${monthName(comparison.previousDate)}` : undefined;
  const delivered = listOf('delivered', books.orders, { of });
  const { margin, pct } = partsMargin(delivered);
  const due = books.orders.flatMap(({ value }) => receivable(value) ?? []);
  const list = benchHref({ lista: 'delivered', em: of });
  return (
    <dl className="grid grid-cols-2 gap-3 lg:col-span-4 lg:grid-cols-3">
      <Figure
        isCard
        label="Entregues"
        value={String(current.deliveredCount)}
        detail={
          previous
            ? compared(
                current.deliveredCount - previous.deliveredCount,
                String(Math.abs(current.deliveredCount - previous.deliveredCount)),
                since,
              )
            : none
        }
        href={list}
      />
      <Figure
        isCard
        label="Faturação"
        value={formatCents(current.revenue)}
        detail={previous ? comparedAmount(current.revenue - previous.revenue, since) : none}
        href={accountsHref({ em: of, linha: 'revenue' })}
      />
      <Figure
        isCard
        label="Lucro"
        value={formatCents(current.total)}
        detail={previous ? comparedAmount(current.total - previous.total, since) : none}
        href={accountsHref({ em: of })}
      />
      <Figure
        isCard
        label="Lucro médio por reparação"
        value={current.average === null ? '—' : formatCents(current.average)}
        detail={typeof previous?.average === 'number' && current.average !== null ? comparedAmount(current.average - previous.average, since) : none}
        href={list}
      />
      <Figure
        isCard
        label="Margem das peças"
        value={formatCents(margin)}
        detail={pct === null ? 'Sem custo de peças' : `${pct}% do custo, nas entregues`}
        href={list}
      />
      <Figure
        isCard
        label="Por receber agora"
        value={formatCents(sum(due))}
        detail={counted(due.length, 'reparação', 'reparações')}
        href={benchHref({ aviso: 'receivable' })}
      />
    </dl>
  );
}

function Charts({ books, of }: { books: Books; of: string }) {
  const months = monthsUntil(of.length === 4 ? `${of}-12` : of, 12);
  return (
    <YearCharts
      points={months.map((month) => {
        const { revenue, total, deliveredCount } = profitIn(books, { of: month });
        return { month, revenue, costs: revenue - total, profit: total, delivered: deliveredCount };
      })}
    />
  );
}

/** From the revenue to the profit, line by line. */
function Costs({ profit, of }: { profit: Profit; of: string }) {
  const { undecidedCount, byCategory } = profit;
  const categories = Object.entries(byCategory).sort(([, a], [, b]) => b - a) as [keyof typeof CATEGORY_LABELS, number][];
  return (
    <Section title={`Contas · ${periodName(of)}`} className="lg:col-span-2">
      <dl className="space-y-1.5">
        {ACCOUNT_LINES.map((line) => (
          <Amount key={line} label={LINE_LABELS[line]} value={formatCents(amountOf(line, profit))} href={accountsHref({ em: of, linha: line })} />
        ))}
        <Amount label="Lucro" value={formatCents(profit.total)} href={accountsHref({ em: of })} isStrong />
      </dl>
      {undecidedCount > 0 && (
        <p className="text-sm">
          {counted(undecidedCount, 'cancelada ainda tem', 'canceladas ainda têm')} peças por decidir: o valor pode mudar.
        </p>
      )}
      {categories.length > 0 && (
        <>
          <h3 className="border-t pt-3 text-sm font-medium">Entregues por categoria</h3>
          <dl className="space-y-1.5">
            {categories.map(([category, count]) => (
              <Amount
                key={category}
                label={CATEGORY_LABELS[category]}
                value={String(count)}
                href={benchHref({ lista: 'delivered', em: of, categoria: category })}
              />
            ))}
          </dl>
        </>
      )}
    </Section>
  );
}

function Bench({ books, of, today }: { books: Books; of: string; today: string }) {
  const days = useAlertDays();
  const { orders, claims } = books;
  const average = averageRepairTenths(listOf('delivered', orders, { of }));
  const onOrder = orders.filter(({ value }) => hasFilter('onOrder', value, today, days)).length;
  const byStatus = COLUMN_ORDER.map((status) => [status, orders.filter(({ value }) => value.status === status).length] as const);
  return (
    <Section title="Bancada agora" className="lg:col-span-2">
      <dl className="space-y-1.5">
        {byStatus.map(
          ([status, count]) =>
            count > 0 && <Amount key={status} label={STATUS_LABELS[status]} value={String(count)} href={benchHref({ estado: status })} />,
        )}
        <Amount label="Em aberto" value={String(sum(byStatus.map(([, count]) => count)))} href={benchHref()} isStrong />
        <Amount label="Com encomendas em curso" value={String(onOrder)} href={benchHref({ aviso: 'onOrder' })} />
        <Amount
          label="Reclamações por resolver"
          value={String(claims.filter(({ value }) => isOpenClaim(value)).length)}
          href={claimsHref({ ver: 'por-resolver' })}
        />
      </dl>
      <h3 className="border-t pt-3 text-sm font-medium">Tempo de reparação · {periodName(of)}</h3>
      <dl>
        <Amount
          label="Média, da receção à entrega"
          value={average === null ? '—' : averageDays(average)}
          href={benchHref({ lista: 'delivered', em: of })}
        />
      </dl>
    </Section>
  );
}

const POSITIONS = TechComparisonStatusSchema.options;

const shareText = (count: number, total: number) => (total === 0 ? '0' : `${count} · ${ratio(count, 100, total)}%`);

/** By the day of the last quote that was sent. */
function Quotes({ books, of, today }: { books: Books; of: string; today: string }) {
  const count = (list: List) => listOf(list, books.orders, { of }).length;
  // Labour alone has no price to compare.
  const compared = POSITIONS.reduce((total, status) => total + count(status), 0);
  const href = (list: List) => benchHref({ lista: list, em: of });
  const sent = count('quoted');
  return (
    <Section title={`Orçamentos · ${periodName(of)}`} className="lg:col-span-2">
      {sent === 0 ? (
        <p className="text-muted-foreground text-sm">Nenhum orçamento enviado.</p>
      ) : (
        <>
          <dl className="space-y-1.5">
            <Amount label="Enviados" value={String(sent)} href={href('quoted')} />
            <Amount label="Aprovados (taxa de aceitação)" value={shareText(count('accepted'), sent)} href={href('accepted')} isStrong />
            <Amount label="Sem aprovação" value={shareText(count('declined'), sent)} href={href('declined')} />
            <Amount label="À espera de resposta" value={shareText(count('waiting'), sent)} href={href('waiting')} />
          </dl>
          <h3 className="border-t pt-3 text-sm font-medium">Face às lojas de referência</h3>
          <dl className="space-y-1.5">
            {POSITIONS.map((status) => (
              <Amount key={status} label={COMPARISON_LABELS[status]} value={shareText(count(status), compared)} href={href(status)} />
            ))}
          </dl>
          {compared < sent && <p className="text-muted-foreground text-xs">Só conta os orçamentos com peças para comparar: {compared} de {sent}.</p>}
        </>
      )}
      <Prices today={today} />
    </Section>
  );
}

/** How the price book is today, whatever the period. */
function Prices({ today }: { today: string }) {
  const { data } = useLive(priceBook);
  const chosen = useLive(settings).data;
  if (!data || chosen === undefined || data.list.length === 0) return null;
  const pricing = chosen?.pricing ?? DEFAULT_PRICING;
  return (
    <>
      <h3 className="border-t pt-3 text-sm font-medium">Preços de referência agora</h3>
      <dl className="space-y-1.5">
        {(['stale', 'withoutReference'] as const).map((filter) => (
          <Amount key={filter} label={PRICE_FILTER_LABELS[filter]} value={String(data.list.filter(({ value }) => passesFilter(value, filter, today, pricing)).length)} href={pricesHref({ ver: filter })} />
        ))}
      </dl>
    </>
  );
}

const TOP = 10;

/** New clients of the period by source, and who recommended more, of all time, as in the app (RF-TECH-89). */
function Referrals({ books, of }: { books: Books; of: string }) {
  const { data, failed } = useLive(clients);
  if (!data) return <Panel>{<Waiting failed={failed} />}</Panel>;
  const fresh = data.list.filter(({ createdAt }) => createdAt !== undefined && dateOfInstant(createdAt).startsWith(of));
  const share = wordOfMouthShare(fresh);
  const ranking = referrersOf(data.list, books.orders);
  return (
    <Panel>
      <InvalidNotice count={data.invalid} />
      <h3 className="text-sm font-medium">Clientes novos · {periodName(of)}</h3>
      <dl className="space-y-1.5">
        <Amount label="Novos" value={String(fresh.length)} href={clientsHref({ novos: of })} isStrong />
        {clientsBySource(fresh, TechReferralSourceSchema.options).map(({ source, count }) => (
          <Amount key={source} label={SOURCE_LABELS[source]} value={String(count)} href={clientsHref({ novos: of, origem: source })} />
        ))}
        {share !== null && (
          <Amount
            label="Boca a boca"
            value={`${fresh.filter(({ value }) => cameFrom(value, 'boca-a-boca')).length} · ${percent(share)}`}
            href={clientsHref({ novos: of, origem: 'boca-a-boca' })}
          />
        )}
      </dl>
      {share !== null && (
        <p className="text-muted-foreground text-xs">Boca a boca: vieram por um cliente ou por outra pessoa. A percentagem só conta quem indicou a origem.</p>
      )}
      <h3 className="border-t pt-3 text-sm font-medium">Quem recomendou, desde sempre</h3>
      {ranking.length === 0 ? (
        <p className="text-muted-foreground text-sm">Ainda nenhum cliente recomendou outro.</p>
      ) : (
        <ol className="divide-y text-sm">
          {ranking.slice(0, TOP).map(({ clientId, clients: brought, delivered, revenue, profit }) => {
            const name = data.find(clientId)?.name;
            return (
              <li key={clientId} className="py-1.5 first:pt-0 last:pb-0">
                <span className="block break-words">
                  {name === undefined ? (
                    DELETED_CLIENT
                  ) : (
                    <HrefLink href={clientHref(clientId)} className="focus-visible:ring-ring/50 rounded-sm underline underline-offset-4 outline-none focus-visible:ring-[3px]">
                      {name}
                    </HrefLink>
                  )}
                </span>
                <span className="text-muted-foreground block text-xs">
                  {counted(brought, 'cliente', 'clientes')} · {counted(delivered, 'entregue', 'entregues')}
                  {delivered > 0 && ` · faturação ${formatCents(revenue)} · lucro ${formatCents(profit)}`}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

const Panel = ({ children }: { children: ReactNode }) => (
  <Section title="Recomendações" className="lg:col-span-2">
    {children}
  </Section>
);
