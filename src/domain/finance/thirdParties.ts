// The people the owner settles with (RF-FIN-16, 17). Positive balance: they owe the owner. The app has the same rules
// in lib/application/third_parties/third_party_actions.dart.
import type { FinanceThirdParty, FinanceTransaction } from '../../contracts/index.ts';
import { normalizeText } from '../shared/text.ts';

export type Direction = NonNullable<FinanceTransaction['direction']>;

export const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ');

/** Two people with the same name could not be told apart in a list. Archived ones count too. */
export function isNameTaken(name: string, all: readonly { id: string; value: FinanceThirdParty }[], ownId?: string): boolean {
  const wanted = normalizeText(cleanName(name));
  return all.some(({ id, value }) => id !== ownId && normalizeText(value.name) === wanted);
}

/** What a settlement does to the balance: what is received stops being owed. */
const effectOf = (direction: Direction, cents: number) => (direction === 'in' ? -cents : cents);

/** Balance after a settlement; `before` is the stored one, when it is changed. */
export function balanceAfter(
  balance: number,
  { direction, amountCents }: { direction: Direction; amountCents: number },
  before?: FinanceTransaction,
): number {
  const old = before?.direction ? effectOf(before.direction, before.amountCents) : 0;
  return balance - old + effectOf(direction, amountCents);
}
