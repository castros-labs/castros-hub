import { useState } from 'react';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { formatDay } from '../../../core/i18n/format.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import type { TransactionsSearch } from '../search.ts';
import type { LedgerNames } from './names.ts';
import { TransactionRow } from './TransactionRow.tsx';

const FIRST_ROWS = 20;

type Props = {
  transactions: readonly Doc<FinanceTransaction>[];
  names: LedgerNames;
  /** The list that opens behind the transaction. */
  search: (tx: FinanceTransaction) => TransactionsSearch;
};

/** The transactions of a ficha, inside a `Section`. */
export function History({ transactions, names, search }: Props) {
  const [isWhole, setWhole] = useState(false);
  return (
    <>
      <ul className="-mx-4 divide-y border-y empty:hidden">
        {transactions.slice(0, isWhole ? undefined : FIRST_ROWS).map(({ id, value }) => (
          <li key={id}>
            <p className="text-muted-foreground px-4 pt-2 text-xs">{formatDay(value.transactionDate)}</p>
            <TransactionRow id={id} tx={value} names={names} search={search(value)} />
          </li>
        ))}
      </ul>
      {!isWhole && transactions.length > FIRST_ROWS && (
        <Button variant="outline" size="sm" onClick={() => setWhole(true)}>
          Mostrar todos ({transactions.length})
        </Button>
      )}
    </>
  );
}
