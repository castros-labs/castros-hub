// What the Hub changes in the parts of a repair: buying, receiving and installing them, and the stock (RF-TECH-16, 18, 21,
// 31, 33, 82). The part, its repair, the stock, the price book and the event for castros-finance are one transaction, that
// writes the same as the app (castros-tech lib/application/parts/part_actions.dart).
import { getDocs, limit, query, where, type Transaction } from 'firebase/firestore/lite';
import { BridgeEventSchema, type BridgeEvent } from '../../../contracts/index.ts';
import { run } from '../../../core/firebase/serverWrites.ts';
import { lisbonDate } from '../../../core/i18n/format.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { isTold, purchaseEvents, withPurchaseEvent, type BridgeWrite } from '../../../domain/tech/bridge.ts';
import { isReplacement } from '../../../domain/tech/claims.ts';
import type { Outcome, Part, PartEdit } from '../../../domain/tech/parts.ts';
import { costLesson } from '../../../domain/tech/priceBook.ts';
import {
  addExtra,
  annul,
  arrive,
  buy,
  correct,
  remove,
  returnToStock,
  setInstalled,
  unarrive,
  takeFromStock,
  type ExtraDraft,
  type PurchaseDraft,
} from '../../../domain/tech/purchases.ts';
import { refuse } from '../../../domain/tech/refusal.ts';
import { numberOf } from '../../../domain/tech/workOrders.ts';
import { putEvents, putOrder, putParts, putStock, readOrder, readShelf, type Done, type Shelf } from './orderWrites.ts';
import { putLessons, readEntries } from './priceLessons.ts';
import { eventRef, inTech, read } from './server.ts';

/** What the owner asked for. */
export type PartAction =
  | { kind: 'buy'; draft: PurchaseDraft }
  | { kind: 'correct'; id: string; draft: PurchaseDraft }
  | { kind: 'annul' | 'unarrive' | 'returnToStock' | 'remove'; id: string }
  | { kind: 'arrive'; id: string; on: string }
  | { kind: 'install'; id: string; isInstalled: boolean }
  | { kind: 'useStock'; id: string; itemId: string }
  /** `id`: of the part that is created. */
  | { kind: 'addExtra'; id: string; draft: ExtraDraft };

export type PartResult = Done & {
  /** Finance already had the purchase: it gets a reversal to confirm. */
  isReversed: boolean;
  /** Finance was told something. */
  isTold: boolean;
};

/** One thing the owner is doing to the parts of a repair. The same object is used again when they repeat it. */
export type PartChange = {
  readonly orderId: string;
  /** As they were on the screen. */
  readonly shown: readonly Part[];
  /** What it may have written: the answer can be lost. */
  readonly tried: { action: string; result: PartResult }[];
};

export const partChangeOf = (orderId: string, shown: readonly Part[]): PartChange => ({ orderId, shown, tried: [] });

const partIdsOf = (action: PartAction): readonly string[] => (action.kind === 'buy' ? action.draft.costs.map(({ id }) => id) : [action.id]);

const valueOf = (parts: readonly Part[], id: string) => stable(parts.find((part) => part.id === id)?.value);

export const changePart = ({ orderId, shown, tried }: PartChange, action: PartAction): Promise<PartResult> =>
  run(async (t) => {
    const now = await readOrder(t, orderId);
    const at = new Date().toISOString();
    const itemId = action.kind === 'useStock' ? action.itemId : action.kind === 'addExtra' ? action.draft.stockItemId : undefined;
    const shelf = await readShelf(t, now, at, itemId);
    const { parts } = shelf;
    // The answer to the last attempt was lost.
    const mine = tried.find((each) => each.action === stable(action) && each.result.outcome.parts.every(({ id, after }) => valueOf(parts, id) === stable(after)));
    if (mine) return mine.result;
    // Another device changed them since they were shown.
    if (partIdsOf(action).some((id) => valueOf(parts, id) !== valueOf(shown, id))) refuse('workOrderChanged');
    await checkFree(action, shelf);

    const { category } = now.order.deviceSnapshot;
    const outcome = outcomeOf(now.order, shelf, action, at);
    const told = action.kind === 'buy' || action.kind === 'correct' || action.kind === 'annul' ? await withEvents(t, { id: orderId, number: numberOf(now.order) }, outcome.parts) : undefined;
    const learned = action.kind === 'buy' || action.kind === 'correct' ? outcome.parts.filter((edit) => isNewCost(action.kind, edit)) : [];
    const entries = await readEntries(t, learned.map(({ after }) => after.priceBookId));

    const edits = told?.parts ?? outcome.parts;
    const events = told?.events ?? [];
    const add = outcome.order.status === now.order.status ? undefined : outcome.order.statusHistory.at(-1);
    const result: PartResult = {
      before: now.order,
      outcome: { ...outcome, parts: edits },
      lastStatusChangeAt: now.raw.lastStatusChangeAt,
      isReversed: events.some(({ kind }) => kind === 'reversal'),
      isTold: events.length > 0,
    };
    tried.push({ action: stable(action) ?? '', result });
    putOrder(t, now, outcome, add && { add });
    putParts(t, orderId, edits);
    putStock(t, outcome.stock);
    putEvents(t, events);
    putLessons(
      t,
      orderId,
      entries,
      learned.map(({ after }) => costLesson(after, category, orderId, after.orderedOn ?? lisbonDate(), entries.get(after.priceBookId) !== undefined)),
    );
    return result;
  });

const isNewCost = (kind: 'buy' | 'correct', { before, after }: PartEdit) => after.unitCostCents > 0 && (kind === 'buy' || before?.unitCostCents !== after.unitCostCents);

/** What the app ties to the part stays true: its claim, and the invoice of its purchase. */
async function checkFree(action: PartAction, { claimed }: Shelf): Promise<void> {
  if (action.kind !== 'annul' && action.kind !== 'unarrive' && action.kind !== 'returnToStock' && action.kind !== 'remove') return;
  const { kind, id } = action;
  if (claimed.has(id) || (kind === 'remove' && isReplacement(id, claimed))) refuse('partHasClaim');
  if (kind === 'annul' && !(await getDocs(query(inTech('invoices'), where('partIds', 'array-contains', id), limit(1)))).empty) refuse('partHasInvoice');
}

function outcomeOf(order: Done['before'], { parts, stock }: Shelf, action: PartAction, at: string): Outcome {
  switch (action.kind) {
    case 'buy':
      return buy(order, parts, action.draft, { at });
    case 'correct':
      return correct(order, parts, action.id, action.draft, { at });
    case 'annul':
      return annul(order, parts, action.id, { at });
    case 'arrive':
      return arrive(order, parts, action.id, action.on, { at, stock });
    case 'unarrive':
      return unarrive(order, parts, action.id, { at });
    case 'install':
      return setInstalled(order, parts, action.id, action.isInstalled ? lisbonDate() : undefined, { at });
    case 'addExtra':
      return addExtra(order, parts, action.id, action.draft, { at, stock });
    case 'useStock':
      return takeFromStock(order, parts, action.id, action.itemId, { at, stock });
    case 'returnToStock':
      return returnToStock(order, parts, action.id, { at, stock });
    case 'remove':
      return remove(order, parts, action.id, { at });
  }
}

/** The parts with the event that each purchase goes on in, and what is written for castros-finance. */
async function withEvents(t: Transaction, { id: woId, number: woNumber }: { id: string; number: string }, edits: readonly PartEdit[]): Promise<{ parts: PartEdit[]; events: BridgeWrite[] }> {
  const all = await Promise.all(
    edits.map(async ({ id: partId, before, after: bought }) => {
      if (!before) throw new Error('purchase of a part that did not exist');
      let current: BridgeEvent | undefined;
      if (isTold(before)) {
        current = before.bridgeEventId === undefined ? undefined : await read(t, eventRef(before.bridgeEventId), BridgeEventSchema);
        if (!current) throw new Error('purchase without its event');
      }
      const after = withPurchaseEvent(partId, before, bought, current);
      return { edit: { id: partId, before, after }, events: purchaseEvents({ woId, woNumber, partId, before, after, current }) };
    }),
  );
  return { parts: all.map(({ edit }) => edit), events: all.flatMap(({ events }) => events) };
}
