// Stock by weighted average cost (castros-tech docs/04-domain/parts-and-stock.md; `tech-stock.json`): what a work order
// takes and puts back. The app has the same rules in lib/domain/stock/stock_rules.dart.
import type { DeviceCategory, TechPart, TechStockItem, TechStockMovement } from '../../contracts/index.ts';
import type { Entry } from '../shared/entry.ts';
import { ratio } from '../shared/money.ts';
import { normalizeText } from '../shared/text.ts';
import { refuse } from './refusal.ts';

/** A movement to create and what it leaves in its item. */
export type StockWrite = { id: string; movement: TechStockMovement; before: TechStockItem | undefined; after: TechStockItem };

/** Units that cost 0 to the next work order. */
const expensedOf = (item: TechStockItem) => Math.max(item.expensedQuantity, 0);

/** "ecra x10" finds "Ecrã · Marca A X10". */
export function matchesItem({ description, model }: TechStockItem, query: string): boolean {
  const text = normalizeText(`${description} ${model ?? ''}`);
  return normalizeText(query).split(' ').every((word) => text.includes(word));
}

/** Taking something back also takes back its weight in the average. */
export function applyMovement(item: TechStockItem, movement: TechStockMovement): TechStockItem {
  const { quantityOnHand: before, avgUnitCostCents: average } = item;
  const { quantity, unitCostCents: cost } = movement;
  const after = before + quantity;
  let avgUnitCostCents = average;
  if (movement.kind === 'in' || movement.undoes !== undefined) {
    const value = average * before + cost * quantity;
    if (quantity > 0) avgUnitCostCents = before <= 0 ? cost : ratio(value, 1, after);
    else if (after > 0 && value >= 0) avgUnitCostCents = ratio(value, 1, after);
  }
  const expensedQuantity = item.expensedQuantity + Math.sign(quantity) * (movement.expensedUnits ?? 0);
  return { ...item, quantityOnHand: after, avgUnitCostCents, expensedQuantity, expensedWoIds: expensedQuantity <= 0 ? undefined : item.expensedWoIds };
}

/**
 * `{partId}-1`, `{partId}-2`… The same on two devices that make the same change: the server takes only one of them.
 */
const nextMovementId = (partId: string, last: string | undefined) =>
  `${partId}-${last === undefined ? 1 : Number(last.slice(last.lastIndexOf('-') + 1)) + 1}`;

type Context = {
  at: string;
  today: string;
  woId: string;
  /** Parts with a claim to their supplier: they are faulty, and never go back. */
  claimed?: ReadonlySet<string>;
};

/** The stock while one change is being made: what it takes and puts back adds up in `writes`. */
export class Stock {
  readonly writes: StockWrite[] = [];
  readonly claimed: ReadonlySet<string>;
  readonly #items: Map<string, TechStockItem>;
  readonly #context: Context;

  constructor(items: readonly Entry<TechStockItem>[], context: Context) {
    this.#items = new Map(items.map(({ id, value }) => [id, value]));
    this.#context = context;
    this.claimed = context.claimed ?? new Set();
  }

  /** The units of `part` come from the item, the ones already expensed first (RF-TECH-21, 71). */
  take(partId: string, part: TechPart, itemId: string): TechPart {
    const item = this.#items.get(itemId) ?? refuse('workOrderChanged');
    const units = Math.min(expensedOf(item), part.quantity);
    const id = nextMovementId(partId, part.stockMovementId);
    this.#add(id, this.#movement(partId, itemId, 'out', -part.quantity, item.avgUnitCostCents, units));
    return {
      ...part,
      source: 'stock',
      state: 'received',
      receivedOn: part.receivedOn ?? this.#context.today,
      installedOn: undefined,
      unitCostCents: item.avgUnitCostCents,
      stockItemId: itemId,
      stockMovementId: id,
      expensedUnits: units === 0 ? undefined : units,
      expensedWoIds: units === 0 ? undefined : item.expensedWoIds,
    };
  }

  /** What `take` took goes back as it left. */
  putBack(partId: string, part: TechPart): TechPart {
    if (this.claimed.has(partId)) refuse('partHasClaim');
    const id = this.#undo(partId, part, part.quantity, part.expensedUnits ?? 0, part.expensedWoIds);
    return { ...part, state: 'backToStock', stockMovementId: id };
  }

  /** A bought part of a cancelled work order: its cost is already the loss of that one. */
  keep(partId: string, part: TechPart, category: DeviceCategory): TechPart {
    const itemId = part.priceBookId;
    const id = nextMovementId(partId, part.stockMovementId);
    this.#add(id, this.#movement(partId, itemId, 'in', part.quantity, part.unitCostCents, part.quantity), {
      whenNew: {
        category,
        model: part.model.trim() || undefined,
        partType: part.partType,
        description: part.description.trim(),
        quantityOnHand: 0,
        avgUnitCostCents: 0,
        expensedQuantity: 0,
        schemaVersion: 1,
      },
      expensedWoIds: [this.#context.woId],
    });
    return { ...part, state: 'keptInInventory', stockItemId: itemId, stockMovementId: id, keepOnArrival: undefined };
  }

  /** The stock still has all of it, at 0. */
  canTakeBack({ stockItemId, quantity }: TechPart): boolean {
    return this.#has(stockItemId, quantity);
  }

  /** What `keep` kept returns to its work order, with its cost. */
  takeBack(partId: string, part: TechPart): TechPart {
    if (!this.canTakeBack(part)) refuse('stockUsed');
    const id = this.#undo(partId, part, -part.quantity, part.quantity);
    return { ...part, state: 'received', installedOn: undefined, stockItemId: undefined, stockMovementId: id };
  }

  /** Takes back `write`, made a moment ago. `last`: the last movement of its part since then. Returns the id of the new one. */
  revert(write: StockWrite, last?: string): string {
    const { quantity, unitCostCents, expensedUnits, undoes, itemId, partId } = write.movement;
    if (partId === undefined) refuse('workOrderChanged');
    if (quantity > 0 && undoes === undefined && !this.#has(itemId, quantity)) refuse('stockUsed');
    const id = nextMovementId(partId, last ?? write.id);
    this.#add(
      id,
      this.#movement(partId, itemId, quantity > 0 ? 'out' : 'in', -quantity, unitCostCents, expensedUnits ?? 0, undoes === undefined ? write.id : undefined),
      { expensedWoIds: write.before?.expensedWoIds },
    );
    return id;
  }

  #has(itemId: string | undefined, quantity: number): boolean {
    const item = itemId === undefined ? undefined : this.#items.get(itemId);
    return item !== undefined && Math.min(item.quantityOnHand, item.expensedQuantity) >= quantity;
  }

  #undo(partId: string, part: TechPart, quantity: number, expensed: number, expensedWoIds?: readonly string[]): string {
    const { stockMovementId: last, stockItemId } = part;
    if (last === undefined || stockItemId === undefined) refuse('workOrderChanged');
    const id = nextMovementId(partId, last);
    this.#add(id, this.#movement(partId, stockItemId, quantity > 0 ? 'in' : 'out', quantity, part.unitCostCents, expensed, last), { expensedWoIds });
    return id;
  }

  #movement(partId: string, itemId: string, kind: 'in' | 'out', quantity: number, unitCostCents: number, expensed: number, undoes?: string): TechStockMovement {
    const { at, today, woId } = this.#context;
    return {
      itemId,
      kind,
      quantity,
      unitCostCents,
      expensedUnits: expensed === 0 ? undefined : expensed,
      undoes,
      movedOn: today,
      at,
      woId,
      partId,
      schemaVersion: 1,
    };
  }

  #add(id: string, movement: TechStockMovement, { whenNew, expensedWoIds = [] }: { whenNew?: TechStockItem; expensedWoIds?: readonly string[] | undefined } = {}): void {
    const before = this.#items.get(movement.itemId);
    const item = before ?? whenNew ?? refuse('workOrderChanged');
    const isIn = movement.quantity > 0;
    // A kept part that returns to its work order is not one of its units any more.
    const left = !isIn && movement.undoes !== undefined ? movement.woId : undefined;
    const moved = applyMovement(item, movement);
    const from = [...new Set([...(moved.expensedWoIds ?? []), ...(isIn ? expensedWoIds : [])])].slice(-20).filter((woId) => woId !== left);
    const after: TechStockItem = {
      ...moved,
      // With units again, it is in use.
      archived: isIn ? undefined : moved.archived,
      expensedWoIds: moved.expensedQuantity <= 0 || from.length === 0 ? undefined : from,
    };
    this.#items.set(movement.itemId, after);
    this.writes.push({ id, movement, before, after });
  }
}
