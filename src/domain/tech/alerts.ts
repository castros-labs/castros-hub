// What needs the owner (RF-TECH-53…55, 85, 86, 90; castros-tech docs/04-domain/dashboards-alerts.md,
// `tech-dates-alerts.json`). The bench, "Hoje" and the dashboard all ask here, as the app does.
import type { TechAlerts, TechClaim, TechWorkOrder } from '../../contracts/index.ts';
import { addDays, dateOfInstant } from '../shared/dates.ts';
import { isOpenClaim, lastStepOn } from './claims.ts';
import { awaitsRefund, lateFrom, needsDecision } from './parts.ts';
import { isOverdue, owesDeposit, receivable } from './payments.ts';
import { isOpen } from './workOrders.ts';

/** While the owner did not change them. */
export const DEFAULT_ALERTS: TechAlerts = { stalledDays: 14, readyDays: 7, partLateDays: 14 };

const CLAIM_STALLED_DAYS = 14;

export const claimStalledDays = (days: TechAlerts) => days.claimStalledDays ?? CLAIM_STALLED_DAYS;

export const isStalledClaim = (claim: TechClaim, today: string, days: TechAlerts) =>
  isOpenClaim(claim) && today >= addDays(lastStepOn(claim), claimStalledDays(days));

const daysAfterChange = (order: TechWorkOrder, days: number) => addDays(dateOfInstant(order.lastStatusChangeAt), days);

/** Has a part that should be here already. */
const isLate = (order: TechWorkOrder, today: string, days: TechAlerts) =>
  Object.values(order.openOrders ?? {}).some((part) => today >= lateFrom(part, days.partLateDays));

const isStalled = (order: TechWorkOrder, today: string, days: TechAlerts) =>
  isOpen(order.status) && order.status !== 'ready' && today >= daysAfterChange(order, days.stalledDays);

/** Ready for so long that the client should be reminded. */
export const isWaitingPickup = (order: TechWorkOrder, today: string, days: TechAlerts) =>
  order.status === 'ready' && today >= daysAfterChange(order, days.readyDays);

/** Under "Atenção", in this order. The names are in the address of the bench. */
export const ATTENTION = ['ready', 'unpaid', 'depositToRefund', 'late', 'arriving', 'stalled', 'undecided'] as const;

/** The others only come from the numbers that open the bench. */
export const BENCH_FILTERS = [...ATTENTION, 'receivable', 'refunds', 'onOrder'] as const;
export type BenchFilter = (typeof BENCH_FILTERS)[number];

/** A number on another page is always the list that it opens. */
export function hasFilter(filter: BenchFilter, order: TechWorkOrder, today: string, days: TechAlerts): boolean {
  switch (filter) {
    case 'ready':
      return order.status === 'ready';
    case 'unpaid':
      return isOverdue(order);
    case 'depositToRefund':
      return owesDeposit(order);
    case 'late':
      return isLate(order, today, days);
    case 'arriving':
      return Object.values(order.openOrders ?? {}).some(({ expectedOn }) => expectedOn === today);
    case 'stalled':
      return isStalled(order, today, days);
    case 'undecided':
      return order.status === 'closed' && needsDecision(order);
    case 'receivable':
      return receivable(order) !== null;
    case 'refunds':
      return awaitsRefund(order);
    case 'onOrder':
      return Object.keys(order.openOrders ?? {}).length > 0;
  }
}
