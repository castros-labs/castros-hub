import { Link } from '@tanstack/react-router';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { formatCents, formatMonth } from '../../../core/i18n/format.ts';
import { monthOf } from '../../../domain/shared/dates.ts';
import type { TransactionsSearch } from '../search.ts';
import { UNCATEGORIZED_LABEL } from '../texts.tsx';
import type { LedgerNames } from './names.ts';

/** The sign says what happened to the account; a transfer between own accounts has none. */
export function signedAmount({ type, direction, amountCents }: FinanceTransaction): string {
  if (type === 'transfer') return formatCents(amountCents);
  const isIn = type === 'income' || (type !== 'expense' && direction === 'in');
  return isIn ? `+${formatCents(amountCents)}` : formatCents(-amountCents);
}

function detailOf(tx: FinanceTransaction, title: string, names: LedgerNames): string {
  const account = names.account(tx.accountId)?.name ?? '—';
  const person = names.thirdParty(tx.thirdParty?.thirdPartyId)?.name;
  const isSettlement = tx.type === 'settlement';
  return [
    tx.status === 'pending' && 'por confirmar',
    tx.status === 'skipped' && 'saltado',
    tx.description !== title && tx.description,
    ...(tx.type === 'transfer'
      ? [`${account} → ${names.account(tx.toAccountId)?.name ?? '—'}`]
      : [tx.categoryId === undefined ? UNCATEGORIZED_LABEL : (names.category(tx.categoryId)?.name ?? '—'), account]),
    // A card purchase can count in another month (RF-FIN-28).
    tx.accountingMonth !== monthOf(tx.transactionDate) && `conta em ${formatMonth(tx.accountingMonth)}`,
    tx.thirdParty && !isSettlement && `${person ?? '—'}: ${formatCents(tx.thirdParty.shareCents)}`,
    isSettlement && person && !title.includes(person) && person,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function TransactionRow({
  id,
  tx,
  names,
  search,
}: {
  id: string;
  tx: FinanceTransaction;
  names: LedgerNames;
  search: TransactionsSearch;
}) {
  // The merchant is the title; the description only when it says something else.
  const title = tx.entityName ?? tx.description;
  const roundUp = tx.roundUp?.cents ?? 0;
  return (
    <Link
      to="/finance/movimentos"
      search={{ ...search, mov: id }}
      className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-4 px-4 py-2.5 outline-none focus-visible:ring-[3px]"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="text-muted-foreground block text-xs break-words">{detailOf(tx, title, names)}</span>
      </span>
      <span className="text-right whitespace-nowrap tabular-nums">
        <span className="block text-sm font-medium">{signedAmount(tx)}</span>
        {roundUp > 0 && <span className="text-muted-foreground block text-xs">+{formatCents(roundUp)} Round Up</span>}
      </span>
    </Link>
  );
}
