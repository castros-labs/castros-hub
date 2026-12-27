import type { FinanceEntity } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { isActive } from '../../../domain/finance/entities.ts';
import type { Doc, Docs } from '../../../core/firebase/documents.ts';
import { entities } from '../data/finance.ts';

export type EntityDoc = Doc<FinanceEntity>;

/** `active` leaves out the ones that were merged into another. */
export function useEntities(): { all: Docs<FinanceEntity> | undefined; active: EntityDoc[] | undefined; failed: boolean } {
  const { data: all, failed } = useLive(entities);
  return { all, active: all?.list.filter(({ value }) => isActive(value)), failed };
}

export const NOT_SAVED = 'A alteração não foi guardada. Verifique a ligação e tente de novo.';
