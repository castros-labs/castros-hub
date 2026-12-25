// The effects matrix (castros-finance docs/04-domain/transactions-and-third-parties.md; finance-effects.json).
// The app has the same rules in lib/domain/ledger/effects.dart.
import type { FinanceCategory, FinanceTransaction } from '../../contracts/index.ts';
import { dayOf, monthOf } from '../shared/dates.ts';

export type LedgerDoc = 'account' | 'summary' | 'statement' | 'portfolio' | 'thirdParty' | 'entity';

/** One number inside one document. `entry` is the key when `field` is a map (byCategory, expenseByDay…). */
export type Effect = { doc: LedgerDoc; id: string; field: string; entry?: string | undefined; value: number };

/** What transactions add to balances and totals: cents, or a count. Never holds a zero, nor the same number twice. */
export type Effects = readonly Effect[];

export function addEffects(...all: readonly Effects[]): Effects {
  const totals = new Map<string, Effect>();
  for (const effect of all.flat()) {
    const key = JSON.stringify([effect.doc, effect.id, effect.field, effect.entry]);
    totals.set(key, { ...effect, value: (totals.get(key)?.value ?? 0) + effect.value });
  }
  return [...totals.values()].filter(({ value }) => value !== 0);
}

export function reverse(effects: Effects): Effects {
  return effects.map((effect) => ({ ...effect, value: -effect.value }));
}

/**
 * It only reads what is stored in the transaction, so reversing it later gives the exact opposite. `category` is the
 * document of `categoryId`; its kind and group never change.
 */
export function effectsOf(tx: FinanceTransaction, category: FinanceCategory | undefined): Effects {
  if (tx.status !== 'confirmed' || tx.deletedAt) return [];
  const amount = tx.amountCents;
  const share = tx.thirdParty?.shareCents ?? 0;
  const own = amount - share;
  const effects: Effect[] = [];

  const account = (id: string | undefined, value: number) => {
    if (id !== undefined) effects.push({ doc: 'account', id, field: 'balanceCents', value });
  };
  const summary = (field: string, value: number, entry?: string) =>
    effects.push({ doc: 'summary', id: tx.accountingMonth, field, entry, value });
  const statement = (value: number) => {
    if (tx.statementId !== undefined) effects.push({ doc: 'statement', id: tx.statementId, field: 'totalCents', value });
  };
  const thirdParty = (value: number) => {
    if (tx.thirdParty) effects.push({ doc: 'thirdParty', id: tx.thirdParty.thirdPartyId, field: 'balanceCents', value });
  };
  // A card purchase dated before the month it counts in is there from its first day.
  const day = String(monthOf(tx.transactionDate) === tx.accountingMonth ? dayOf(tx.transactionDate) : 1).padStart(2, '0');
  const byCategory = () => {
    if (!category) return; // "Por categorizar": in the total only.
    summary('byCategory', own, tx.categoryId);
    summary('byGroup', own, category.group);
  };

  switch (tx.type) {
    case 'expense':
      if (category?.kind === 'neutral') {
        account(tx.accountId, -amount);
        summary('neutralCents', amount);
      } else {
        const roundUp = tx.roundUp?.cents ?? 0;
        account(tx.accountId, -(amount + roundUp));
        if (category?.kind === 'activity') {
          summary('activityOutCents', own);
          summary('activityByDay', -own, day);
        } else {
          summary('expenseCents', own);
          summary('expenseByDay', own, day);
          byCategory();
        }
        summary('neutralCents', share);
        summary('roundUpCents', roundUp);
        summary('investedCents', roundUp);
        if (tx.roundUp) effects.push({ doc: 'portfolio', id: tx.roundUp.portfolioId, field: 'contributedCents', value: roundUp });
        thirdParty(share);
      }
      statement(amount);
      break;
    case 'income':
      account(tx.accountId, amount);
      if (category?.kind === 'neutral') {
        summary('neutralCents', amount);
      } else {
        if (category?.kind === 'activity') {
          summary('activityInCents', own);
          summary('activityByDay', own, day);
        } else {
          summary('incomeCents', own);
          summary('incomeByDay', own, day);
          byCategory();
        }
        summary('neutralCents', share);
        thirdParty(-share);
      }
      statement(-amount);
      break;
    case 'transfer':
      account(tx.accountId, -amount);
      account(tx.toAccountId, amount);
      summary('neutralCents', amount);
      // Payment of a card, as it was allocated (RF-FIN-30).
      for (const [id, value] of Object.entries(tx.statementPayments ?? {})) {
        effects.push({ doc: 'statement', id, field: 'paidCents', value });
      }
      break;
    case 'investment': {
      const buy = tx.direction === 'out';
      account(tx.accountId, buy ? -amount : amount);
      if (buy) account(tx.toAccountId, amount);
      summary('neutralCents', amount);
      summary('investedCents', buy ? amount : -amount);
      break;
    }
    case 'settlement': {
      const received = tx.direction === 'in';
      account(tx.accountId, received ? amount : -amount);
      summary('neutralCents', amount);
      thirdParty(received ? -amount : amount);
    }
  }
  summary('txCount', 1);
  // The history of the entity (RF-FIN-25): one more transaction in this category.
  if ((tx.type === 'expense' || tx.type === 'income') && tx.entityId !== undefined && category && category.kind !== 'neutral') {
    effects.push({ doc: 'entity', id: tx.entityId, field: 'categoryStats', entry: tx.categoryId, value: 1 });
  }
  return addEffects(effects);
}
