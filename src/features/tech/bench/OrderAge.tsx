import { cn } from '../../../components/cn.ts';
import type { TechAlerts, TechWorkOrder } from '../../../contracts/index.ts';
import { hasFilter, isWaitingPickup } from '../../../domain/tech/alerts.ts';
import { daysInState } from '../../../domain/tech/workOrders.ts';
import { daysAgo } from '../texts.tsx';

/** What needs the owner, the most urgent first. Undefined when nothing does. */
function warningOf(order: TechWorkOrder, today: string, days: TechAlerts): string | undefined {
  const ago = daysAgo(daysInState(order, today));
  if (hasFilter('late', order, today, days)) return 'encomenda atrasada';
  if (hasFilter('stalled', order, today, days)) return `parada ${ago}`;
  if (isWaitingPickup(order, today, days)) return `pronta ${ago}`;
  if (hasFilter('unpaid', order, today, days)) return 'por pagar';
  if (hasFilter('depositToRefund', order, today, days)) return 'sinal por devolver';
  if (hasFilter('undecided', order, today, days)) return 'peças por decidir';
  if (hasFilter('refunds', order, today, days)) return 'reembolso por receber';
  return undefined;
}

/** "parada há 16 dias", or how long it has been in its state. The warnings are bold, not only coloured. */
export function OrderAge({ order, today, days }: { order: TechWorkOrder; today: string; days: TechAlerts }) {
  const warning = warningOf(order, today, days);
  return <span className={cn(warning && 'text-destructive font-semibold')}>{warning ?? daysAgo(daysInState(order, today))}</span>;
}
