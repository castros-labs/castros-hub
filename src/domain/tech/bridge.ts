// What tells castros-finance that personal money moved (RF-TECH-31, 33; `events` of `tech-payments.json` and of
// `tech-cancelled-parts.json`). Built from the contract only, with ids that repeat when the write does. The app has the
// same rules in lib/domain/bridge/bridge_rules.dart.
import type { BridgeEvent, TechPayment, TechReturnShipment } from '../../contracts/index.ts';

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
