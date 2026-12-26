// What the Finance module gives to "Hoje" (RF-HUB-41, 42).
import type { AttentionItem } from '../../components/AttentionList.tsx';
import { HrefLink } from '../../components/HrefLink.tsx';
import { Section } from '../../components/Section.tsx';
import type { FinanceAccount, FinanceCardStatement, FinanceRecurring } from '../../contracts/index.ts';
import { formatCents, formatDate, formatDay, formatMonth, monthName } from '../../core/i18n/format.ts';
import { useLive } from '../../core/live.ts';
import { useOnline } from '../../core/online.ts';
import { availableBalance } from '../../domain/finance/accounts.ts';
import { compareMonth, savingsRatePct } from '../../domain/finance/month.ts';
import { datesUntil } from '../../domain/finance/recurring.ts';
import { billsOf } from '../../domain/finance/statements.ts';
import { addDays, addMonths, monthOf } from '../../domain/shared/dates.ts';
import { sum } from '../../domain/shared/money.ts';
import { accounts, cardStatements, pendingTransactions, settings, summaries, summaryKey } from './data/finance.ts';
import type { Doc, Docs } from './data/documents.ts';
import { plainAmount, recurringName, useReview } from './recurring/recurring.ts';
import { transactionsHref } from './search.ts';
import { billText, comparedAmount, comparedPoints, comparedSince, counted, InvalidNotice } from './texts.tsx';

const NEXT_DAYS = 7;

/** One line per card: several statements to pay would hide the rest. */
function cardItems(all: Docs<FinanceAccount>, statements: Docs<FinanceCardStatement>, today: string): AttentionItem[] {
  const until = addDays(today, NEXT_DAYS);
  return all.list.flatMap(({ id, value: { name, archived, creditCard } }) => {
    if (archived || !creditCard) return [];
    const bills = billsOf(id, creditCard.paymentDay, statements.list, today);
    const items: AttentionItem[] = [];
    // From the oldest to the newest.
    const toPay = bills.filter((bill) => bill.status === 'closed');
    const oldest = toPay[0];
    if (oldest) {
      const isLate = oldest.paymentDate < today;
      items.push({
        id: `card-${id}`,
        module: 'finance',
        title: toPay.length === 1 ? `Extrato ${name}` : `${toPay.length} extratos ${name}`,
        detail: billText(oldest, today),
        amount: formatCents(sum(toPay.map((bill) => bill.due))),
        href: transactionsHref({ extrato: oldest.id }),
        urgency: isLate ? 'late' : 'now',
        date: oldest.paymentDate,
      });
    }
    for (const bill of bills) {
      if (bill.status !== 'open' || bill.due === 0 || bill.paymentDate > until) continue;
      items.push({
        id: `bill-${bill.id}`,
        module: 'finance',
        title: `Extrato ${name}`,
        detail: billText(bill, today),
        amount: formatCents(bill.due),
        href: transactionsHref({ extrato: bill.id }),
        urgency: 'soon',
        date: bill.paymentDate,
      });
    }
    return items;
  });
}

/** The months that are due are created at once and become pending; without a connection they still show here. */
function recurringItems(all: readonly Doc<FinanceRecurring>[], today: string, online: boolean): AttentionItem[] {
  return all.flatMap(({ id, value }) =>
    datesUntil(value, addDays(today, NEXT_DAYS))
      .filter((date) => date > today || !online)
      .map((date) => ({
        id: `rec-${id}-${date}`,
        module: 'finance' as const,
        title: recurringName(value),
        detail: formatDay(date),
        amount: plainAmount(value),
        href: `/finance/recorrentes/${id}`,
        urgency: date > today ? ('soon' as const) : ('now' as const),
        date,
      })),
  );
}

export type Attention = { items: AttentionItem[]; isLoading: boolean; failed: boolean; invalid: number };

export function useFinanceAttention(today: string): Attention {
  const all = useLive(accounts);
  const statements = useLive(cardStatements);
  const pending = useLive(pendingTransactions);
  const { recurring, toReview, failed: noRecurring } = useReview();
  const main = useLive(settings);
  const online = useOnline();

  const items: AttentionItem[] = [];
  if (main.data !== undefined && !main.data?.onboardingCompletedAt) {
    items.push({
      id: 'setup',
      module: 'finance',
      title: 'Acabar a configuração inicial',
      detail: 'Contas, cartões, métodos de pagamento e categorias',
      href: '/finance/configuracao',
      urgency: 'now',
    });
  }
  if (all.data && statements.data) items.push(...cardItems(all.data, statements.data, today));
  if (recurring && toReview) {
    items.push(...recurringItems(recurring.list.filter(({ id }) => !toReview.has(id)), today, online));
    const [first, ...others] = toReview;
    if (first !== undefined) {
      items.push({
        id: 'recurring-review',
        module: 'finance',
        title: counted(toReview.size, 'recorrente por rever', 'recorrentes por rever'),
        detail: 'Sem criar movimentos: algo foi arquivado ou apagado',
        href: others.length === 0 ? `/finance/recorrentes/${first}` : '/finance/recorrentes',
        urgency: 'now',
      });
    }
  }
  const waiting = pending.data?.list ?? [];
  // The newest first, so the last one waits for longer.
  const oldest = waiting.at(-1)?.value.transactionDate;
  if (oldest) {
    items.push({
      id: 'pending',
      module: 'finance',
      title: counted(waiting.length, 'movimento por confirmar', 'movimentos por confirmar'),
      detail: `Desde ${formatDate(oldest)}`,
      href: transactionsHref({ estado: 'pendentes' }),
      urgency: 'now',
      date: oldest,
    });
  }
  const parts = [all, statements, pending, { data: toReview && recurring, failed: noRecurring }];
  return {
    items,
    isLoading: parts.some((part) => part.data === undefined && !part.failed),
    failed: parts.some((part) => part.failed),
    invalid: sum(parts.map((part) => part.data?.invalid ?? 0)),
  };
}

/** "Este mês": available balance, spending against the same day of the previous month, and savings rate. */
export function FinanceTodayCard({ today }: { today: string }) {
  const month = monthOf(today);
  const before = addMonths(month, -1);
  const all = useLive(accounts);
  const months = useLive(summaries(summaryKey(before, month)));
  const title = `Finance · ${formatMonth(month)}`;

  if (!all.data || !months.data) {
    const failed = all.failed || months.failed;
    return (
      <Section title={title}>
        <p className="text-muted-foreground text-sm">{failed ? 'Não foi possível ler os dados.' : 'A carregar…'}</p>
      </Section>
    );
  }
  if (all.data.list.length === 0) {
    return (
      <Section title={title}>
        <InvalidNotice count={all.data.invalid} />
        <p className="text-muted-foreground text-sm">Ainda não há contas.</p>
      </Section>
    );
  }

  const comparison = compareMonth(today, months.data.find(month), months.data.find(before));
  const { current, previous } = comparison;
  const since = comparedSince(comparison);
  const rate = savingsRatePct(current);
  const previousRate = previous && savingsRatePct(previous);
  return (
    <Section title={title}>
      <InvalidNotice count={months.data.invalid} />
      <dl className="grid gap-3 sm:grid-cols-3">
        <Figure label="Disponível" href="/finance" value={formatCents(availableBalance(all.data.list.map((a) => a.value)))}>
          Numerário e contas à ordem
        </Figure>
        <Figure label="Gastos" href={transactionsHref({ mes: month, tipo: 'expense' })} value={formatCents(current.expense)}>
          {previous ? comparedAmount(current.expense - previous.expense, since) : `Sem comparação com ${monthName(before)}`}
        </Figure>
        <Figure label="Taxa de poupança" href={transactionsHref({ mes: month })} value={rate === null ? '—' : `${rate} %`}>
          {rate === null
            ? 'Sem rendimentos este mês'
            : previousRate === null
              ? `Sem comparação com ${monthName(before)}`
              : comparedPoints(rate - previousRate, since)}
        </Figure>
      </dl>
    </Section>
  );
}

function Figure({ label, value, href, children }: { label: string; value: string; href: string; children: string }) {
  return (
    <div className="hover:bg-accent focus-within:ring-ring/50 relative rounded-md border p-3 focus-within:ring-[3px]">
      <dt className="text-muted-foreground text-sm">
        <HrefLink href={href} className="outline-none after:absolute after:inset-0">
          {label}
        </HrefLink>
      </dt>
      <dd>
        <span className="block text-2xl font-semibold tracking-tight">{value}</span>
        <span className="text-muted-foreground block text-xs">{children}</span>
      </dd>
    </div>
  );
}
