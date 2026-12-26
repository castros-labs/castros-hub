import { Link } from '@tanstack/react-router';
import { cn } from '../../../components/cn.ts';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { formatCents, formatMonth } from '../../../core/i18n/format.ts';
import { canSelect } from '../../../domain/finance/bulk.ts';
import { monthOf } from '../../../domain/shared/dates.ts';
import type { TransactionsSearch } from '../search.ts';
import { UNCATEGORIZED_LABEL } from '../texts.tsx';
import { signedAmount } from './amount.ts';
import type { LedgerNames } from './names.ts';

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

type RowProps = { id: string; tx: FinanceTransaction; names: LedgerNames };

function RowText({ tx, names }: Omit<RowProps, 'id'>) {
  // The merchant is the title; the description only when it says something else.
  const title = tx.entityName ?? tx.description;
  const roundUp = tx.roundUp?.cents ?? 0;
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="text-muted-foreground block text-xs break-words">{detailOf(tx, title, names)}</span>
      </span>
      <span className="text-right whitespace-nowrap tabular-nums">
        <span className="block text-sm font-medium">{signedAmount(tx)}</span>
        {roundUp > 0 && <span className="text-muted-foreground block text-xs">+{formatCents(roundUp)} Round Up</span>}
      </span>
    </>
  );
}

export function TransactionRow({ id, tx, names, search }: RowProps & { search: TransactionsSearch }) {
  return (
    <Link
      to="/finance/movimentos"
      search={{ ...search, mov: id }}
      className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-4 px-4 py-2.5 outline-none focus-visible:ring-[3px]"
    >
      <RowText tx={tx} names={names} />
    </Link>
  );
}

/** While several are being chosen (RF-FIN-88). One that cannot be changed with others has no box. */
export function SelectableRow({ id, tx, names, isSelected, disabled, onSelect }: RowProps & { isSelected: boolean; disabled: boolean; onSelect: (id: string, isSelected: boolean) => void }) {
  const row = 'flex items-center gap-4 px-4 py-2.5';
  if (!canSelect(tx)) {
    return (
      <div className={cn(row, 'opacity-60')}>
        <span className="size-4 shrink-0" />
        <RowText tx={tx} names={names} />
      </div>
    );
  }
  return (
    <label className={cn(row, 'hover:bg-accent has-checked:bg-accent has-focus-visible:ring-ring/50 cursor-pointer has-focus-visible:ring-[3px]')}>
      <input
        type="checkbox"
        checked={isSelected}
        disabled={disabled}
        onChange={(e) => onSelect(id, e.target.checked)}
        className="size-4 shrink-0 outline-none"
      />
      <RowText tx={tx} names={names} />
    </label>
  );
}
