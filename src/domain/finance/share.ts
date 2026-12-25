// "Por conta de" (RF-FIN-15; finance-third-party-share.json).
import type { FinanceThirdPartyShare } from '../../contracts/index.ts';
import { ratio } from '../shared/money.ts';

/** Whose part it is, and how much, as the owner says it. A percentage follows the amount; euros stay as typed. */
export type ThirdPartyPart = { thirdPartyId: string } & ({ percent: number } | { cents: number });

export function partOf({ thirdPartyId, fixed, shareCents, sharePct }: FinanceThirdPartyShare): ThirdPartyPart {
  return fixed ? { thirdPartyId, cents: shareCents } : { thirdPartyId, percent: sharePct };
}

/**
 * The part of an amount, rounded half-even. Undefined when it is not possible: a percentage out of 1…100, or euros
 * that are zero or more than the amount.
 */
export function shareOf(part: ThirdPartyPart, amountCents: number): FinanceThirdPartyShare | undefined {
  const { thirdPartyId } = part;
  if ('cents' in part) {
    if (part.cents <= 0 || part.cents > amountCents) return undefined;
    // Only a reference, so it never reads as "nothing".
    const nearest = Math.min(Math.max(ratio(part.cents, 100, amountCents), 1), 100);
    return { thirdPartyId, sharePct: nearest, shareCents: part.cents, fixed: true };
  }
  if (!Number.isInteger(part.percent) || part.percent < 1 || part.percent > 100) return undefined;
  return { thirdPartyId, sharePct: part.percent, shareCents: ratio(amountCents, part.percent, 100) };
}
