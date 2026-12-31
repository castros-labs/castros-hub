// Clients and recommendations (castros-tech docs/04-domain/clients-devices-gdpr.md; `tech-referrals.json`): only the
// direct ones, without chains.
import type { TechClient, TechReferralSource } from '../../contracts/index.ts';
import type { Entry } from '../shared/entry.ts';
import { ratio, sum } from '../shared/money.ts';
import { normalizeText } from '../shared/text.ts';
import { profitOf } from './payments.ts';
import { deliveredOn } from './profit.ts';
import type { Order } from './workOrders.ts';

export type Client = Entry<TechClient>;

/** What the clients that somebody recommended brought. The profit is only for the owner. */
export type Referrer = { clientId: string; clients: number; delivered: number; revenue: number; profit: number };

/** "joao" finds "João", and "912 345" finds +351912345678 (RF-TECH-02). */
export function matchesClient(client: TechClient, query: string): boolean {
  const wanted = normalizeText(query);
  if (!wanted || wanted.split(' ').every((word) => client.nameNormalized.includes(word))) return true;
  if (client.phoneE164 === undefined || /[^\d\s+().-]/.test(wanted)) return false;
  const digits = wanted.replace(/\D/g, '').replace(/^00/, '');
  return digits !== '' && client.phoneE164.includes(digits);
}

/** Same name or same phone (RF-TECH-01). */
export const duplicatesOf = (clients: readonly Client[], name: string, phoneE164: string | undefined): Client[] => {
  const wanted = normalizeText(name);
  return clients.filter(({ value }) => value.nameNormalized === wanted || (phoneE164 !== undefined && value.phoneE164 === phoneE164));
};

export const recommendedBy = (clients: readonly Client[], id: string) =>
  clients.filter(({ value }) => value.referral.answer.referredByClientId === id);

/** The one that recommended more clients first, and then the one that brought more money. */
export function referrersOf(clients: readonly Client[], orders: readonly Order[]): Referrer[] {
  const referrerOf = new Map(clients.map(({ id, value }) => [id, value.referral.answer.referredByClientId]));
  const found = new Map<string, Referrer>();
  for (const clientId of referrerOf.values()) {
    if (clientId === undefined) continue;
    const row = found.get(clientId) ?? { clientId, clients: 0, delivered: 0, revenue: 0, profit: 0 };
    found.set(clientId, { ...row, clients: row.clients + 1 });
  }
  for (const { value: order } of orders) {
    const row = found.get(referrerOf.get(order.clientId) ?? '');
    // Back in warranty, it was still delivered.
    if (!row || deliveredOn(order) === undefined) continue;
    row.delivered += 1;
    row.revenue += order.finalPriceCents ?? 0;
    row.profit += profitOf(order) ?? 0;
  }
  return [...found.values()].sort((a, b) => b.clients - a.clients || b.revenue - a.revenue || (a.clientId < b.clientId ? -1 : 1));
}

/** Clients by where they came from, the most common first. `sources` gives the order of the ones with the same count. */
export function clientsBySource(
  clients: readonly Client[],
  sources: readonly TechReferralSource[],
): { source: TechReferralSource; count: number }[] {
  const count = (source: TechReferralSource) => clients.filter(({ value }) => value.referral.answer.source === source).length;
  return sources
    .map((source) => ({ source, count: count(source) }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count);
}

const isWordOfMouth = (source: TechReferralSource) => source === 'client' || source === 'person';

export const cameFrom = ({ referral }: TechClient, source: TechReferralSource | 'boca-a-boca') =>
  source === 'boca-a-boca' ? isWordOfMouth(referral.answer.source) : referral.answer.source === source;

/** "Boca a boca", in basis points of the clients with a known source. Null without any. */
export function wordOfMouthShare(clients: readonly Client[]): number | null {
  const known = clients.map(({ value }) => value.referral.answer.source).filter((source) => source !== 'unknown');
  return known.length === 0 ? null : ratio(sum(known.map((source) => (isWordOfMouth(source) ? 1 : 0))), 10_000, known.length);
}
