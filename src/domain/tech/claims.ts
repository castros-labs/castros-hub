// Claims to the suppliers (castros-tech docs/04-domain/suppliers-and-warranty-claims.md; `tech-warranty.json`). A claim
// has the id of its part. Only what reading them needs: the steps are in the app.
import type { TechClaim } from '../../contracts/index.ts';
import { sum } from '../shared/money.ts';

/** Money of a claim on the day it moved. A refund is negative. */
export type ClaimCost = { on: string; amount: number };

const isConfirmed = ({ status }: TechClaim) => status === 'confirmedReplacement' || status === 'confirmedRefund';

/** "O fornecedor reembolsa os portes?": only when the fault was confirmed and there was something to pay. */
const isShippingRefundAsked = (claim: TechClaim) => isConfirmed(claim) && (claim.shipment?.shippingCents ?? 0) > 0;

export const awaitsReplacement = (claim: TechClaim) =>
  claim.status === 'confirmedReplacement' && claim.replacement === undefined;

/** Still waits for the owner, for the supplier, or for something that was promised. */
export function isOpenClaim(claim: TechClaim): boolean {
  if (claim.deletedAt !== undefined) return false;
  return (
    claim.status === 'exceptionRequested' ||
    claim.status === 'rmaOpen' ||
    claim.status === 'shipped' ||
    awaitsReplacement(claim) ||
    claim.partRefund?.state === 'expected' ||
    claim.shippingRefund?.state === 'expected' ||
    (isShippingRefundAsked(claim) && claim.shippingRefund === undefined)
  );
}

export function lastStepOn(claim: TechClaim): string {
  return [
    claim.exceptionDecidedOn,
    claim.rmaOpenedOn,
    claim.shipment?.shippedOn,
    claim.resolvedOn,
    claim.replacement?.receivedOn,
    claim.partRefund?.receivedOn,
    claim.shippingRefund?.receivedOn,
  ].reduce<string>((last, day) => (day !== undefined && day > last ? day : last), claim.openedOn);
}

/** The replacement costs 0: the faulty part was already counted. */
export function claimCosts({ shipment, partRefund, shippingRefund }: TechClaim): ClaimCost[] {
  const costs: ClaimCost[] = [];
  if (shipment && shipment.shippingCents > 0) costs.push({ on: shipment.shippedOn, amount: shipment.shippingCents });
  for (const refund of [partRefund, shippingRefund]) {
    if (refund?.state === 'received' && refund.receivedOn !== undefined && refund.amountCents > 0) {
      costs.push({ on: refund.receivedOn, amount: -refund.amountCents });
    }
  }
  return costs;
}

export const claimCost = (claim: TechClaim) => sum(claimCosts(claim).map(({ amount }) => amount));
