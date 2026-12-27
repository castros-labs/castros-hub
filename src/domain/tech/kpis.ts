// Other figures of the dashboard (RF-TECH-91; castros-tech docs/04-domain/dashboards-alerts.md#kpis).
import type { TechWorkOrder } from '../../contracts/index.ts';
import { daysBetween } from '../shared/dates.ts';
import { ratio, sum } from '../shared/money.ts';
import { deliveredOn, isIn, type Period } from './profit.ts';
import type { Order } from './workOrders.ts';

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

/** The lists behind the figures of a period. The names are in the address of the bench. */
export const LISTS = ['delivered', 'quoted', 'accepted', 'declined', 'waiting', 'competitive', 'close', 'aboveCompetitor', 'incomplete'] as const;
export type List = (typeof LISTS)[number];

/** `quoted` and the ones after it look at the last quote that was sent, by the day it was. */
export function isListed(list: List, order: TechWorkOrder, period: Period): boolean {
  if (list === 'delivered') {
    const day = deliveredOn(order);
    return day !== undefined && isIn(period, day);
  }
  const { quote, quoteInternal, closure } = order;
  if (!quote || !isIn(period, quote.sentOn)) return false;
  const isAccepted = quote.approvedOn !== undefined;
  switch (list) {
    case 'quoted':
      return true;
    case 'accepted':
      return isAccepted;
    case 'declined':
      return !isAccepted && closure !== undefined;
    case 'waiting':
      return !isAccepted && closure === undefined;
    default:
      return quoteInternal?.comparison?.status === list;
  }
}

export const listOf = (list: List, orders: readonly Order[], period: Period) =>
  orders.filter(({ value }) => isListed(list, value, period));
