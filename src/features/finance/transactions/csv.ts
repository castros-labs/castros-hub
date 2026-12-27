// "Exportar CSV" (RF-FIN-89): what the list shows, from what is here already.
import { showNotice } from '../../../components/notice.tsx';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { download } from '../../../core/download.ts';
import { toCsv, type Cell } from '../../../core/i18n/csv.ts';
import { formatDate } from '../../../core/i18n/format.ts';
import { ownCents } from '../../../domain/finance/transactions.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { counted, TYPE_LABELS, UNCATEGORIZED_LABEL } from '../texts.tsx';
import { signOf } from './amount.ts';
import type { LedgerNames } from './names.ts';

const STATUS_LABELS: Record<FinanceTransaction['status'], string> = {
  confirmed: 'Confirmado',
  pending: 'Por confirmar',
  skipped: 'Saltado',
};

const COLUMNS: readonly (readonly [string, (tx: FinanceTransaction, names: LedgerNames) => Cell])[] = [
  ['Data', (tx) => formatDate(tx.transactionDate)],
  ['Estado', (tx) => STATUS_LABELS[tx.status]],
  ['Tipo', (tx) => TYPE_LABELS[tx.type]],
  ['Comerciante', (tx) => tx.entityName],
  ['Descrição', (tx) => tx.description],
  ['Categoria', (tx, names) => (tx.categoryId === undefined ? UNCATEGORIZED_LABEL : names.category(tx.categoryId)?.name)],
  ['Conta', (tx, names) => names.account(tx.accountId)?.name],
  ['Conta de destino', (tx, names) => names.account(tx.toAccountId)?.name],
  ['Método', (tx, names) => names.method(tx.paymentMethodId)?.name],
  ['Valor', (tx) => signOf(tx) * tx.amountCents],
  ['Round Up', (tx) => tx.roundUp?.cents || undefined],
  ['Por conta de', (tx, names) => names.thirdParty(tx.thirdParty?.thirdPartyId)?.name],
  ['Parte da outra pessoa', (tx) => tx.thirdParty && signOf(tx) * tx.thirdParty.shareCents],
  // The other types never count as spent or earned.
  ['A minha parte', (tx) => (tx.type === 'expense' || tx.type === 'income' ? signOf(tx) * ownCents(tx) : undefined)],
  ['Mês em que conta', (tx) => tx.accountingMonth],
  ['Notas', (tx) => tx.notes],
];

/** `period` is the month of the list, or the day of today for the other ones. */
export function exportCsv(transactions: readonly Doc<FinanceTransaction>[], names: LedgerNames, period: string): void {
  const rows = transactions.map(({ value }) => COLUMNS.map(([, cell]) => cell(value, names)));
  download(`movimentos-${period}.csv`, 'text/csv;charset=utf-8', toCsv([COLUMNS.map(([title]) => title), ...rows]));
  showNotice(`${counted(rows.length, 'movimento exportado', 'movimentos exportados')}. O ficheiro não vai cifrado: guarde-o num sítio seguro.`);
}
