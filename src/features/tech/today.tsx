// What the Tech module gives to "Hoje" (RF-HUB-41, 42). No names of clients.
import type { AttentionItem } from '../../components/AttentionList.tsx';
import { Figure } from '../../components/Figure.tsx';
import { Section } from '../../components/Section.tsx';
import { InvalidNotice } from '../../components/states.tsx';
import type { TechAlerts, TechClaim } from '../../contracts/index.ts';
import type { Doc } from '../../core/firebase/documents.ts';
import { compared, comparedAmount, comparedSince } from '../../core/i18n/compare.ts';
import { formatCents, formatMonth, monthName } from '../../core/i18n/format.ts';
import { useLive } from '../../core/live.ts';
import { monthOf } from '../../domain/shared/dates.ts';
import { sum } from '../../domain/shared/money.ts';
import { counted } from '../../domain/shared/text.ts';
import { ATTENTION, claimStalledDays, hasFilter, isStalledClaim, isWaitingPickup } from '../../domain/tech/alerts.ts';
import { receivable } from '../../domain/tech/payments.ts';
import { compareProfit } from '../../domain/tech/profit.ts';
import type { Order } from '../../domain/tech/workOrders.ts';
import { useBooks } from './dashboard/books.ts';
import { claims, workOrders } from './data/tech.ts';
import { useAlertDays } from './hooks.ts';
import { Waiting } from './parts.tsx';
import { accountsHref, benchHref, claimsHref } from './search.ts';
import { atLeast } from './texts.tsx';

type Subject = (typeof ATTENTION)[number];

/** One and many, after the number. */
const TITLES: Record<Subject, [string, string]> = {
  ready: ['pronta por levantar', 'prontas por levantar'],
  unpaid: ['entregue por pagar', 'entregues por pagar'],
  depositToRefund: ['sinal por devolver', 'sinais por devolver'],
  late: ['com encomenda atrasada', 'com encomenda atrasada'],
  arriving: ['com peças previstas para hoje', 'com peças previstas para hoje'],
  stalled: ['parada', 'paradas'],
  undecided: ['cancelada com peças por decidir', 'canceladas com peças por decidir'],
};

function orderItems(orders: readonly Order[], today: string, days: TechAlerts): AttentionItem[] {
  const waiting = orders.filter(({ value }) => isWaitingPickup(value, today, days)).length;
  const details: Record<Subject, string> = {
    ready: waiting > 0 ? `${waiting} ${atLeast(days.readyDays)}` : 'Já se pode avisar o cliente',
    unpaid: 'Falta receber o valor final, ou parte dele',
    depositToRefund: 'Reparações canceladas',
    late: 'Já deviam ter chegado',
    arriving: 'Por rececionar',
    stalled: `Há ${days.stalledDays === 1 ? '1 dia' : `${days.stalledDays} dias`} ou mais no mesmo estado`,
    undecided: 'Guardar no stock ou devolver ao fornecedor',
  };
  return ATTENTION.flatMap((subject) => {
    const count = orders.filter(({ value }) => hasFilter(subject, value, today, days)).length;
    if (count === 0) return [];
    const isCalm = subject === 'arriving' || (subject === 'ready' && waiting === 0);
    return {
      id: `tech-${subject}`,
      module: 'tech' as const,
      title: counted(count, ...TITLES[subject]),
      detail: details[subject],
      href: benchHref({ aviso: subject }),
      urgency: isCalm ? ('now' as const) : ('late' as const),
    };
  });
}

function claimItems(all: readonly Doc<TechClaim>[], today: string, days: TechAlerts): AttentionItem[] {
  const count = all.filter(({ value }) => isStalledClaim(value, today, days)).length;
  if (count === 0) return [];
  const since = atLeast(claimStalledDays(days));
  return [
    {
      id: 'tech-claims',
      module: 'tech',
      title: counted(count, 'reclamação parada', 'reclamações paradas'),
      detail: `H${since.slice(1)} sem novidades do fornecedor`,
      href: claimsHref({ ver: 'paradas' }),
      urgency: 'late',
    },
  ];
}

/** The same lines as the "Hoje" of the app (RF-TECH-90). */
export function useTechAttention(today: string) {
  const days = useAlertDays();
  const orders = useLive(workOrders);
  const claimed = useLive(claims);
  const parts = [orders, claimed];
  return {
    items: [...orderItems(orders.data?.list ?? [], today, days), ...claimItems(claimed.data?.list ?? [], today, days)],
    isLoading: parts.some((part) => part.data === undefined && !part.failed),
    failed: parts.some((part) => part.failed),
    invalid: sum(parts.map((part) => part.data?.invalid ?? 0)),
  };
}

/** "Este mês" against the same day of the previous one (RF-TECH-51). */
export function TechTodayCard({ today }: { today: string }) {
  const month = monthOf(today);
  const { books, failed, invalid } = useBooks();
  const title = `Tech · ${formatMonth(month)}`;
  if (!books) {
    return (
      <Section title={title}>
        <Waiting failed={failed} />
      </Section>
    );
  }
  if (books.orders.length === 0) {
    return (
      <Section title={title}>
        <InvalidNotice count={invalid} />
        <p className="text-muted-foreground text-sm">Ainda não há reparações.</p>
      </Section>
    );
  }
  const comparison = compareProfit(books, today);
  const { current, previous } = comparison;
  const since = comparedSince(comparison);
  const none = `Sem comparação com ${monthName(comparison.previousDate)}`;
  const more = current.deliveredCount - (previous?.deliveredCount ?? 0);
  const due = books.orders.flatMap(({ value }) => receivable(value) ?? []);
  return (
    <Section title={title}>
      <InvalidNotice count={invalid} />
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Figure
          label="Entregues"
          href={benchHref({ lista: 'delivered', em: month })}
          value={String(current.deliveredCount)}
          detail={previous ? compared(more, String(Math.abs(more)), since) : none}
        />
        <Figure
          label="Faturação"
          href={accountsHref({ em: month, linha: 'revenue' })}
          value={formatCents(current.revenue)}
          detail={previous ? comparedAmount(current.revenue - previous.revenue, since) : none}
        />
        <Figure
          label="Lucro"
          href={accountsHref({ em: month })}
          value={formatCents(current.total)}
          detail={previous ? comparedAmount(current.total - previous.total, since) : none}
        />
        <Figure
          label="Por receber agora"
          href={benchHref({ aviso: 'receivable' })}
          value={formatCents(sum(due))}
          detail={counted(due.length, 'reparação', 'reparações')}
        />
      </dl>
    </Section>
  );
}
