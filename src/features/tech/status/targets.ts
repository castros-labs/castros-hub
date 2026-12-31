import type { TechWorkOrder, TechWorkOrderStatus } from '../../../contracts/index.ts';
import { optionsOf } from '../../../domain/tech/status.ts';

/** Where a repair can go from here. "Aguarda Aprovação" starts with a quote, which is made in the app. */
export const targetsOf = (order: TechWorkOrder): TechWorkOrderStatus[] => optionsOf(order).filter((to) => to !== 'awaitingApproval' || order.quote !== undefined);
