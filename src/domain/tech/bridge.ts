// What tells castros-finance that personal money moved (RF-TECH-31, 33; `events` of `tech-payments.json`, of
// `tech-part-orders.json` and of `tech-cancelled-parts.json`). Built from the contract only, with ids that repeat when the write does. The app has the
// same rules in lib/domain/bridge/bridge_rules.dart.
import type { BridgeEvent, TechPart, TechPayment, TechReturnShipment } from '../../contracts/index.ts';

/** same: the event exists and only gets its new values. */
export type BridgeWrite = { kind: 'same' | 'reversal' | 'created'; event: BridgeEvent };

type Source = { woId: string; woNumber: string };

export const paymentEventId = (woId: string, paymentId: string) => `wo-${woId}-pay-${paymentId}`;
export const shippingEventId = (woId: string, number: string) => `wo-${woId}-ret-${number}`;
export const refundEventId = (woId: string, number: string) => `wo-${woId}-rfd-${number}`;

const directionOf = ({ kind }: TechPayment) => (kind === 'refund' ? 'out' : 'in');

/** False when Finance has nothing to know, as a deposit that after all was a payment. */
export const movesMoney = (before: TechPayment, after: TechPayment) =>
  directionOf(before) !== directionOf(after) ||
  before.amountCents !== after.amountCents ||
  before.receivedOn !== after.receivedOn ||
  before.fundingKey !== after.fundingKey;

/**
 * Event of a payment after a correction. The number that follows, and not another at random: the same correction made
 * twice stays one.
 */
export function eventIdAfter({ eventId, status }: BridgeEvent): string {
  if (status === 'pending') return eventId;
  const at = eventId.lastIndexOf('-') + 1;
  return `${eventId.slice(0, at)}${Number(eventId.slice(at)) + 1}`;
}

/** From `current` to `next`. Undefined is no money: before the first one, or once it does not count. */
function writesOf(woNumber: string, current: BridgeEvent | undefined, next: BridgeEvent | undefined): BridgeWrite[] {
  const created: BridgeWrite[] = next ? [{ kind: 'created', event: next }] : [];
  if (!current) return created;
  if (current.status === 'pending') return [{ kind: 'same', event: next ?? { ...current, status: 'dismissed' } }];
  const { eventId, direction, amountCents, occurredOn, fundingKey, reference } = current;
  const reversal: BridgeEvent = {
    eventId: `${eventId}-rev-1`,
    kind: 'reversal',
    direction: direction === 'in' ? 'out' : 'in',
    amountCents,
    occurredOn,
    fundingKey,
    description: `${woNumber} · estorno`,
    reference,
    reversesEventId: eventId,
    status: 'pending',
    schemaVersion: 1,
  };
  return [{ kind: 'reversal', event: reversal }, ...created];
}

type PaymentChange = Source & {
  paymentId: string;
  after: TechPayment;
  /** Absent for a new one. */
  before?: TechPayment | undefined;
  /** The event of `before`. */
  current?: BridgeEvent | undefined;
};

/**
 * Recording, correcting or annulling (`after` has `annulledAt`) a payment. After Finance dealt with its event, that one
 * is reversed and a correction goes on in the next, which `after` has to carry: see `eventIdAfter`.
 */
export function paymentEvents({ woId, woNumber, paymentId, before, after, current }: PaymentChange): BridgeWrite[] {
  const isAnnulled = after.annulledAt !== undefined;
  if (before && !isAnnulled && !movesMoney(before, after)) return [];
  const next: BridgeEvent = {
    eventId: after.eventId,
    kind: 'woPayment',
    direction: directionOf(after),
    amountCents: after.amountCents,
    occurredOn: after.receivedOn,
    fundingKey: after.fundingKey,
    // Never a name or anything else of the client.
    description: `${woNumber} · ${after.kind === 'refund' ? 'reembolso' : 'pagamento'}`,
    reference: { woId, woNumber, paymentId },
    status: 'pending',
    schemaVersion: 1,
  };
  return writesOf(woNumber, before && current, isAnnulled ? undefined : next);
}

const purchaseAmount = ({ unitCostCents, quantity, shippingCents = 0 }: TechPart) => unitCostCents * quantity + shippingCents;

/** Finance only knows about a purchase that cost something and was not already paid. */
export const isTold = (part: TechPart) => part.orderedOn !== undefined && part.fundingKey !== undefined && purchaseAmount(part) > 0;

/** False when Finance has nothing to know, as another tracking number. */
export const movesPurchase = (before: TechPart, after: TechPart) =>
  isTold(before) !== isTold(after) ||
  (isTold(after) &&
    (purchaseAmount(before) !== purchaseAmount(after) || before.orderedOn !== after.orderedOn || before.fundingKey !== after.fundingKey));

/** The event after `last`, which the part already used: `part-{id}`, `part-{id}n2`, `part-{id}n3`… */
export function partEventId(partId: string, last?: string): string {
  const first = `part-${partId}`;
  if (last === undefined) return first;
  const rest = last.slice(first.length);
  return `${first}n${rest === '' ? 2 : Number(rest.slice(1)) + 1}`;
}

/** `after` with the event that its purchase goes on in. One that Finance did not see yet only gets the new values. */
export function withPurchaseEvent(partId: string, before: TechPart, after: TechPart, current: BridgeEvent | undefined): TechPart {
  const goesOn = isTold(before) && current?.status === 'pending';
  return isTold(after) && movesPurchase(before, after) && !goesOn ? { ...after, bridgeEventId: partEventId(partId, before.bridgeEventId) } : after;
}

type PurchaseChange = Source & {
  partId: string;
  before: TechPart;
  /** Nothing is bought in it: the purchase was annulled. It carries its event already: see `withPurchaseEvent`. */
  after: TechPart;
  /** The event of `before`. */
  current?: BridgeEvent | undefined;
};

/** Buying, correcting or annulling the purchase of a part. */
export function purchaseEvents({ woId, woNumber, partId, before, after, current }: PurchaseChange): BridgeWrite[] {
  if (!movesPurchase(before, after)) return [];
  const { bridgeEventId: eventId, orderedOn, fundingKey } = after;
  const next: BridgeEvent | undefined =
    isTold(after) && eventId !== undefined && orderedOn !== undefined && fundingKey !== undefined
      ? {
          eventId,
          kind: 'partPurchase',
          direction: 'out',
          amountCents: purchaseAmount(after),
          occurredOn: orderedOn,
          fundingKey,
          description: `${woNumber} · peça`,
          reference: { woId, woNumber, partId },
          status: 'pending',
          schemaVersion: 1,
        }
      : undefined;
  return writesOf(woNumber, isTold(before) ? current : undefined, next);
}

/** Parts that are sent back to a supplier. The refund is only told once received, which is done in the app. */
export function shipmentEvents({ woId, woNumber }: Source, shipment: TechReturnShipment): BridgeWrite[] {
  const { shippingCents, shippingFundingKey, shippingEventId: eventId, sentOn } = shipment;
  if (shippingFundingKey === undefined || shippingCents <= 0) return [];
  return writesOf(woNumber, undefined, {
    eventId,
    kind: 'partReturnShipping',
    direction: 'out',
    amountCents: shippingCents,
    occurredOn: sentOn,
    fundingKey: shippingFundingKey,
    description: `${woNumber} · portes de devolução`,
    reference: { woId, woNumber },
    status: 'pending',
    schemaVersion: 1,
  });
}
