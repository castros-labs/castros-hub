// Credit card statements (castros-finance docs/04-domain/credit-card-cycle.md; finance-card-statements.json).
// The app has the same rules in lib/domain/ledger/statements.dart.
import type { FinanceCardStatement, FinanceStatementStatus } from '../../contracts/index.ts';
import { dateIn, daysInMonth } from '../shared/dates.ts';

/** A stored statement with what is calculated from all the statements of the card. */
export type CardBill = {
  id: string;
  statement: FinanceCardStatement;
  /** Still to pay, never negative. */
  due: number;
  status: FinanceStatementStatus;
  paymentDate: string;
};

/**
 * What is due in each statement, from the oldest to the newest, and the credit that is left. What was paid in
 * excess goes to the oldest debt; a refund or a cashback only to newer statements.
 */
export function settle(statements: readonly { total: number; paid: number }[]): { dues: number[]; credit: number } {
  let credit = 0;
  let excess = 0;
  const dues = statements.map(({ total, paid }) => {
    const left = total - paid;
    const surplus = Math.max(-left, 0);
    const fromPayments = Math.min(Math.max(paid, 0), surplus);
    excess += fromPayments;
    credit += surplus - fromPayments;
    const used = Math.min(Math.max(left, 0), credit);
    credit -= used;
    return Math.max(left, 0) - used;
  });
  const settled = dues.map((due) => {
    const used = Math.min(due, excess);
    excess -= used;
    return due - used;
  });
  return { dues: settled, credit: credit + excess };
}

/**
 * A payment goes to the oldest statement with debt first; the rest is credit in `openId`, the statement in progress
 * (RF-FIN-30). `dues` goes from the oldest to the newest.
 */
export function allocate(amountCents: number, dues: readonly { id: string; due: number }[], openId: string): Record<string, number> {
  const payments: Record<string, number> = {};
  let left = amountCents;
  for (const { id, due } of dues) {
    const pay = Math.min(left, due);
    if (pay <= 0) continue;
    payments[id] = pay;
    left -= pay;
  }
  if (left > 0) payments[openId] = (payments[openId] ?? 0) + left;
  return payments;
}

export function statusOf(today: string, periodEnd: string, due: number): FinanceStatementStatus {
  if (today <= periodEnd) return 'open';
  return due > 0 ? 'closed' : 'paid';
}

/** Day the statement of a month is paid, or the last one of a shorter month. */
export function paymentDate(accountingMonth: string, paymentDay: number): string {
  return dateIn(accountingMonth, Math.min(paymentDay, daysInMonth(accountingMonth)));
}

/** The statements of a card, from the oldest to the newest. `without` takes a payment out first: the one being edited. */
export function billsOf(
  accountId: string,
  paymentDay: number,
  statements: readonly { id: string; value: FinanceCardStatement }[],
  today: string,
  without: Readonly<Record<string, number>> = {},
): CardBill[] {
  // Same account, so the month at the end of the id gives the order.
  const own = statements.filter(({ value }) => value.accountId === accountId).sort((a, b) => (a.id < b.id ? -1 : 1));
  const { dues } = settle(own.map(({ id, value }) => ({ total: value.totalCents, paid: value.paidCents - (without[id] ?? 0) })));
  return own.map(({ id, value }, i) => {
    const due = dues[i] ?? 0;
    return {
      id,
      statement: value,
      due,
      status: statusOf(today, value.periodEnd, due),
      paymentDate: paymentDate(value.accountingMonth, paymentDay),
    };
  });
}

/** More than 80% of the limit is used (RF-FIN-31). */
export function isUsageHigh(balanceCents: number, limitCents: number): boolean {
  return -balanceCents * 100 > limitCents * 80;
}
