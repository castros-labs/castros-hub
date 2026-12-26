// Which transactions take a receipt, and where it goes in Google Drive (castros-finance docs/04-domain/receipt-scan.md).
// The same rules as castros-finance lib/domain/receipts/receipt_file.dart. What changes in the transaction later does
// not move or rename the file.
import type { FinanceTransaction } from '../../contracts/index.ts';

/** Those of the bridge belong to Tech, and a skipped month did not happen. */
export const takesReceipt = (tx: FinanceTransaction): boolean =>
  (tx.type === 'expense' || tx.type === 'income' || tx.type === 'settlement') &&
  tx.status !== 'skipped' &&
  tx.bridgeEventId === undefined &&
  !tx.deletedAt;

export const receiptFolder = ({ transactionDate }: FinanceTransaction): string =>
  `Finance/Receipts/${transactionDate.slice(0, 7).replace('-', '/')}`;

/** Not accepted by Windows, where the owner may keep a copy. */
// eslint-disable-next-line no-control-regex
const NOT_IN_NAMES = /[\\/:*?"<>|\x00-\x1f]/g;

/** `2026-12-15_Loja A_12,40.pdf` */
export function receiptName({ transactionDate, entityName, description, amountCents }: FinanceTransaction): string {
  const who = (entityName ?? description).replace(NOT_IN_NAMES, ' ').replace(/\s+/g, ' ').trim();
  const amount = `${Math.trunc(amountCents / 100)},${String(amountCents % 100).padStart(2, '0')}`;
  return `${transactionDate}_${who}_${amount}.pdf`;
}
