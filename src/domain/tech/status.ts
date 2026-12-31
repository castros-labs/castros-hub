// Changes of state of a work order (castros-tech docs/04-domain/wo-lifecycle.md; `tech-work-orders.json`). The app has
// the same rules in lib/domain/workorders/work_order_rules.dart.
import type { TechClosureReason, TechRepairWarranty, TechStatusChange, TechWorkOrder, TechWorkOrderStatus } from '../../contracts/index.ts';
import { addDays } from '../shared/dates.ts';
import { withSummary } from './payments.ts';
import { refuse } from './refusal.ts';
import { isCovered, STATUSES } from './workOrders.ts';

/** What is missing for a change of state. */
export type StatusIssue =
  | 'notAllowed'
  | 'needsReason'
  | 'needsQuote'
  | 'needsApproval'
  | 'needsResolution'
  | 'needsFinalPrice'
  | 'priceNotMultipleOf5'
  | 'needsConfirmation';

/** A change of state and what the owner answered on the way. */
export type StatusChange = {
  to: TechWorkOrderStatus;
  /** Kept in the history. Mandatory to go back. */
  note?: string | undefined;
  resolution?: string | undefined;
  finalPriceCents?: number | undefined;
  deliveredOn?: string | undefined;
  /** In the work after a return in warranty: the warranty starts again. */
  partReplaced?: boolean | undefined;
  closureReason?: TechClosureReason | undefined;
  /** The owner accepts a return after the warranty. */
  confirmed?: boolean | undefined;
};

const MAIN: readonly TechWorkOrderStatus[] = [
  'received',
  'diagnosing',
  'awaitingApproval',
  'awaitingParts',
  'awaitingRepair',
  'repairing',
  'ready',
  'delivered',
];

/** Work done after a return in warranty. */
const REWORK: readonly TechWorkOrderStatus[] = ['delivered', 'inWarranty', 'ready', 'delivered'];

export const MAX_HISTORY = 50;

const text = (value: string | undefined) => value?.trim() || undefined;

export const isMultipleOf5 = (cents: number) => cents % 500 === 0;

/** Oldest first, also when two devices added to it. */
export const oldestFirst = (history: readonly TechStatusChange[]) => [...history].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

/** The state it had before it was cancelled. */
export const beforeClosing = (order: TechWorkOrder): TechWorkOrderStatus =>
  oldestFirst(order.statusHistory).findLast(({ status }) => status !== 'closed')?.status ?? 'received';

export const isApproved = (order: TechWorkOrder) => order.quote?.approvedOn !== undefined;

/** Sent, and waiting for the client. */
export const isPending = (order: TechWorkOrder) => order.quote !== undefined && !isApproved(order);

const needsResolution = (status: TechWorkOrderStatus) => status === 'ready' || status === 'delivered';

/** Undefined when the change can be made. */
export function check(order: TechWorkOrder, change: StatusChange, today: string): StatusIssue | undefined {
  const { status: from } = order;
  const { to } = change;
  const hasReason = text(change.note) !== undefined || change.closureReason !== undefined;
  const wasDelivered = order.deliveredOn !== undefined;
  if (from === 'closed') return to === beforeClosing(order) ? undefined : 'notAllowed';
  if (to === 'closed') {
    if (wasDelivered || from === 'delivered') return 'notAllowed';
    return hasReason ? undefined : 'needsReason';
  }
  if (from === 'delivered' && to === 'inWarranty') {
    return change.confirmed || isCovered(order, today) ? undefined : 'needsConfirmation';
  }
  const path = from === 'delivered' ? (order.warrantyReopenCount === 0 ? MAIN : []) : wasDelivered ? REWORK : MAIN;
  const at = path.indexOf(from);
  if (at < 0 || from === to) return 'notAllowed';
  // The approved quote is put back instead.
  if (from === 'awaitingApproval' && to === 'diagnosing' && order.previousQuote) return 'notAllowed';
  if (at > 0 && path[at - 1] === to) return hasReason ? undefined : 'needsReason';
  if (!path.includes(to, at + 1)) return 'notAllowed';
  if (!wasDelivered) {
    if (to === 'awaitingApproval') return order.quote ? undefined : 'needsQuote';
    if (isPending(order) && MAIN.indexOf(to) > MAIN.indexOf('awaitingApproval')) return 'needsApproval';
  }
  if (needsResolution(to) && !text(change.resolution ?? order.resolution)) return 'needsResolution';
  if (to === 'delivered') {
    const price = change.finalPriceCents ?? order.finalPriceCents;
    if (price === undefined) return 'needsFinalPrice';
    if (!isMultipleOf5(price)) return 'priceNotMultipleOf5';
  }
  return undefined;
}

/** From work to do to work done, also when "Pronta" is skipped. */
export const finishesRepair = (from: TechWorkOrderStatus, to: TechWorkOrderStatus) =>
  (to === 'ready' && from !== 'delivered' && from !== 'closed') ||
  // From "Em Garantia" it is a return that never was.
  (to === 'delivered' && from !== 'ready' && from !== 'inWarranty' && from !== 'closed');

export const isBack = (order: TechWorkOrder, to: TechWorkOrderStatus) =>
  order.status !== 'closed' && to !== 'closed' && check(order, { to }, order.receivedOn) === 'needsReason';

/** Every state it can go to, whatever is still missing. */
export const optionsOf = (order: TechWorkOrder): TechWorkOrderStatus[] =>
  STATUSES.filter((to) => {
    const issue = check(order, { to }, order.receivedOn);
    // First the client approves the quote.
    return issue !== 'notAllowed' && !(issue === 'needsApproval' && needsResolution(to));
  });

const NEXT: Partial<Record<TechWorkOrderStatus, TechWorkOrderStatus>> = {
  received: 'diagnosing',
  diagnosing: 'awaitingApproval',
  awaitingApproval: 'awaitingRepair',
  awaitingParts: 'awaitingRepair',
  awaitingRepair: 'repairing',
  repairing: 'ready',
  inWarranty: 'ready',
  ready: 'delivered',
};

/** The usual next step. Approving the quote decides itself between waiting for parts and the repair. */
export const nextOf = (order: TechWorkOrder) => NEXT[order.status];

/** `order` in the state `to`, with its entry in the history and nothing else changed. */
export function enter(order: TechWorkOrder, to: TechWorkOrderStatus, at: string, note?: string): TechWorkOrder {
  const all = [...oldestFirst(order.statusHistory), { status: to, at, ...(note !== undefined && { note }) }];
  return { ...order, status: to, statusHistory: all.slice(-MAX_HISTORY), lastStatusChangeAt: at };
}

/** Counted from `on`, when there is one. */
export const startWarranty = (warranty: TechRepairWarranty, on: string): TechRepairWarranty => ({
  ...warranty,
  until: warranty.enabled ? addDays(on, warranty.days) : undefined,
});

export const withPrice = (order: TechWorkOrder, price: number): TechWorkOrder =>
  withSummary({ ...order, finalPriceCents: price, laborCents: price - order.partsClientCents - (order.shippingClientCents ?? 0) });

/** `order` after `change`. */
export function applyChange(order: TechWorkOrder, change: StatusChange, { at, today }: { at: string; today: string }): TechWorkOrder {
  if (check(order, change, today)) refuse('statusChange');
  const { status: from } = order;
  const { to } = change;
  const wasDelivered = order.deliveredOn !== undefined;
  const after = enter({ ...order, resolution: text(change.resolution) ?? order.resolution }, to, at, text(change.note));
  if (to === 'closed') {
    const reason = change.closureReason ?? 'other';
    after.closure = { outcome: 'cancelled', reason, note: reason === 'other' ? text(change.note) : undefined, closedOn: today };
  } else if (from === 'closed') {
    after.closure = undefined;
  } else if (from === 'delivered' && to === 'inWarranty') {
    after.warrantyReopenCount += 1;
  } else if (from === 'inWarranty' && to === 'delivered') {
    // It never came back: it was a mistake.
    after.warrantyReopenCount -= 1;
  } else if (from === 'delivered') {
    // It was not delivered after all.
    after.deliveredOn = undefined;
    after.repairWarranty = { ...order.repairWarranty, until: undefined };
  } else if (to === 'delivered') {
    const on = change.deliveredOn ?? today;
    after.deliveredOn = wasDelivered ? order.deliveredOn : on;
    after.redeliveredOn = wasDelivered ? on : undefined;
    if (!wasDelivered || change.partReplaced) after.repairWarranty = startWarranty(order.repairWarranty, on);
    const price = change.finalPriceCents ?? order.finalPriceCents ?? refuse('statusChange');
    return withPrice(after, price);
  }
  return withSummary(after);
}
