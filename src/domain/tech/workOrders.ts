// Life of a work order (castros-tech docs/04-domain/wo-lifecycle.md; `tech-work-orders.json`). Only what reading it
// needs: the changes of state are in the app.
import type { TechStatusChange, TechWorkOrder, TechWorkOrderStatus } from '../../contracts/index.ts';
import type { Entry } from '../shared/entry.ts';
import { dateOfInstant, daysBetween } from '../shared/dates.ts';
import { normalizeText } from '../shared/text.ts';

export type Order = Entry<TechWorkOrder>;

/** The bench: what waits for the owner comes first; the rest follows the life of a repair. */
export const BENCH_ORDER = [
  'awaitingRepair',
  'received',
  'diagnosing',
  'awaitingApproval',
  'awaitingParts',
  'repairing',
  'inWarranty',
  'ready',
] as const satisfies readonly TechWorkOrderStatus[];

/** The columns of the bench: the life of a repair from left to right. */
export const COLUMN_ORDER = [
  'received',
  'diagnosing',
  'awaitingApproval',
  'awaitingParts',
  'awaitingRepair',
  'repairing',
  'ready',
  'inWarranty',
] as const satisfies readonly TechWorkOrderStatus[];

export const STATUSES = [...COLUMN_ORDER, 'delivered', 'closed'] as const satisfies readonly TechWorkOrderStatus[];

export const isOpen = (status: TechWorkOrderStatus) => status !== 'delivered' && status !== 'closed';

export const numberOf = (order: TechWorkOrder) => order.woNumber ?? order.provisionalNumber;

export const deviceName = ({ brand, model }: { brand?: string | undefined; model?: string | undefined }) =>
  [brand, model].filter(Boolean).join(' ');

export const daysInState = (order: TechWorkOrder, today: string) => daysBetween(dateOfInstant(order.lastStatusChangeAt), today);

export type Step = TechStatusChange & {
  /** Until the next step; undefined in the last one. */
  lastedMs: number | undefined;
};

/** Every change of state, the newest first, also when two devices added to it (RF-TECH-10). */
export function historyOf(order: TechWorkOrder): Step[] {
  const all = [...order.statusHistory].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return all
    .map((step, i) => {
      const next = all[i + 1];
      return { ...step, lastedMs: next && Date.parse(next.at) - Date.parse(step.at) };
    })
    .reverse();
}

/** The last change of state comes first. */
export const newestFirst = (a: Order, b: Order) =>
  Date.parse(b.value.lastStatusChangeAt) - Date.parse(a.value.lastStatusChangeAt) || (a.id < b.id ? -1 : 1);

export const isCovered = (order: TechWorkOrder, today: string) =>
  order.repairWarranty.until !== undefined && today <= order.repairWarranty.until;

/** "Possível garantia" (RF-TECH-05): the delivered work order that still covers the device. */
export function possibleWarranty(orders: readonly Order[], deviceId: string, today: string): Order | undefined {
  const until = (order: Order) => order.value.repairWarranty.until ?? '';
  return orders
    .filter(({ value }) => value.deviceId === deviceId && value.status === 'delivered' && isCovered(value, today))
    .reduce<Order | undefined>((best, order) => (best && until(best) >= until(order) ? best : order), undefined);
}

/** "42" finds WO-0042, "joao" finds "João". `clientName` is the name today; the snapshot is the one at intake. */
export function matchesOrder(order: TechWorkOrder, query: string, clientName?: string): boolean {
  const wanted = normalizeText(query);
  if (!wanted) return true;
  const text = normalizeText(
    [numberOf(order), order.provisionalNumber, clientName ?? order.clientSnapshot.name, deviceName(order.deviceSnapshot)].join(' '),
  );
  return wanted.split(' ').every((word) => text.includes(word));
}
