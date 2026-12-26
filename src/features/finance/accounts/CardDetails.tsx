import { cn } from '../../../components/cn.ts';
import { HrefLink } from '../../../components/HrefLink.tsx';
import type { FinanceAccount, FinanceCreditCard } from '../../../contracts/index.ts';
import { formatCents, formatMonth } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { billsOf, isUsageHigh } from '../../../domain/finance/statements.ts';
import { cardStatements } from '../data/finance.ts';
import { transactionsHref } from '../search.ts';
import { billText } from '../texts.tsx';

/** Debt and what is left of the limit (RF-FIN-31). */
export function CardUsage({ account: { balanceCents }, card: { limitCents } }: { account: FinanceAccount; card: FinanceCreditCard }) {
  return (
    <>
      <p className="text-sm">
        {balanceCents > 0 ? 'Crédito a seu favor' : 'Em dívida'}{' '}
        <strong className="font-semibold">{formatCents(Math.abs(balanceCents))}</strong> · Disponível {formatCents(limitCents + balanceCents)} de{' '}
        {formatCents(limitCents)}
      </p>
      {isUsageHigh(balanceCents, limitCents) && <p className="text-destructive text-sm font-medium">Mais de 80% do limite usado.</p>}
    </>
  );
}

/** The statements of a card, from the newest; `last`: only so many. */
export function CardBills({ id, card, today, last }: { id: string; card: FinanceCreditCard; today: string; last?: number }) {
  const { data: statements, failed } = useLive(cardStatements);
  if (!statements) return failed && <p className="text-muted-foreground text-sm">Não foi possível ler os extratos.</p>;
  const all = billsOf(id, card.paymentDay, statements.list, today).reverse();
  if (all.length === 0) return <p className="text-muted-foreground text-sm">Ainda sem extratos.</p>;
  return (
    <ul className="divide-y text-sm">
      {all.slice(0, last).map((bill) => (
        <li key={bill.id}>
          <HrefLink
            href={transactionsHref({ extrato: bill.id })}
            className="hover:bg-accent focus-visible:ring-ring/50 -mx-2 flex justify-between gap-4 rounded-md px-2 py-2 outline-none focus-visible:ring-[3px]"
          >
            <span className="min-w-0">
              <span className="block">{formatMonth(bill.statement.accountingMonth)}</span>
              <span className={cn('block text-xs', bill.status === 'closed' ? 'text-destructive font-medium' : 'text-muted-foreground')}>
                {billText(bill, today)}
              </span>
            </span>
            <span className="text-right whitespace-nowrap tabular-nums">
              <span className="block font-medium">{formatCents(bill.statement.totalCents)}</span>
              {bill.due > 0 && bill.due !== bill.statement.totalCents && (
                <span className="text-muted-foreground block text-xs">falta {formatCents(bill.due)}</span>
              )}
            </span>
          </HrefLink>
        </li>
      ))}
    </ul>
  );
}
