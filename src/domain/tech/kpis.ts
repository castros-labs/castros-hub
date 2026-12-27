// Other figures of the dashboard (RF-TECH-91; castros-tech docs/04-domain/dashboards-alerts.md#kpis).
import type { TechComparisonStatus, TechWorkOrder } from '../../contracts/index.ts';
import { daysBetween } from '../shared/dates.ts';
import { ratio, sum } from '../shared/money.ts';
import { deliveredOn, isIn, type Period } from './profit.ts';
import type { Order } from './workOrders.ts';

export const deliveredIn = (orders: readonly Order[], period: Period) =>
  orders.filter(({ value }) => {
    const day = deliveredOn(value);
    return day !== undefined && isIn(period, day);
  });

/** From the intake to the first delivery, in tenths of a day. Null when nothing was delivered. */
export function averageRepairTenths(delivered: readonly Order[]): number | null {
  const days = delivered.map(({ value }) => daysBetween(value.receivedOn, value.deliveredOn ?? value.receivedOn));
  return days.length === 0 ? null : ratio(sum(days), 10, days.length);
}

/** Price for the client less cost, of the parts of delivered work orders. Without the ones of returns in warranty. */
export function partsMargin(delivered: readonly Order[]): { margin: number; pct: number | null } {
  const client = sum(delivered.map(({ value }) => value.partsClientCents));
  const cost = sum(delivered.map(({ value }) => value.partsCostCents - (value.warrantyCost?.partsCents ?? 0)));
  return { margin: client - cost, pct: cost > 0 ? ratio(client - cost, 100, cost) : null };
}

/** The last quote that was sent in the period, or the approved one that it did not replace. */
const quoteIn = (order: TechWorkOrder, period: Period) => (order.quote && isIn(period, order.quote.sentOn) ? order.quote : undefined);

/** Quotes sent in the period and what the client said. */
export function quoteAnswers(orders: readonly Order[], period: Period) {
  const sent = orders.filter(({ value }) => quoteIn(value, period));
  const accepted = sent.filter(({ value }) => value.quote?.approvedOn !== undefined).length;
  const declined = sent.filter(
    ({ value }) => value.quote?.approvedOn === undefined && value.closure?.reason === 'quoteDeclined',
  ).length;
  const answered = accepted + declined;
  return { sent: sent.length, accepted, declined, pct: answered === 0 ? null : ratio(accepted, 100, answered) };
}

/** Quotes sent in the period against the cheapest reference shop. */
export function quotePositions(orders: readonly Order[], period: Period): Partial<Record<TechComparisonStatus, number>> {
  const found: Partial<Record<TechComparisonStatus, number>> = {};
  for (const { value } of orders) {
    const status = quoteIn(value, period) && value.quoteInternal?.comparison?.status;
    if (status) found[status] = (found[status] ?? 0) + 1;
  }
  return found;
}
