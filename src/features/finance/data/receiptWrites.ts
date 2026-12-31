// The receipt of a transaction that exists, in the owner's Google Drive (RF-FIN-77, 82, 83). Nothing here changes an
// amount, a balance or a month, so the transaction keeps its version. The app does the same with a queue
// (castros-finance lib/application/receipts/receipt_keeper.dart); here everything happens at once, with a connection.
//
// Every step can be repeated: the same file is found in its folder, and the same reference is written once.
import { deleteField, doc, getDocs, limit, query, Timestamp, where, type Transaction } from 'firebase/firestore/lite';
import {
  FinanceReceiptSchema,
  FinanceTransactionSchema,
  type FinanceReceipt,
  type FinanceTransaction,
} from '../../../contracts/index.ts';
import { openDrive } from '../../../core/drive/access.ts';
import { isWhole, type DriveClient, type DriveFile } from '../../../core/drive/client.ts';
import { resolveFolder } from '../../../core/drive/folders.ts';
import { receiptFolder, receiptName, takesReceipt } from '../../../domain/finance/receiptPlace.ts';
import { LedgerError } from '../../../domain/finance/record.ts';
import { run, stamp } from '../../../core/firebase/serverWrites.ts';
import { inFinance, read } from './server.ts';

const MIME_TYPE = 'application/pdf';

/** Google has something else than what was sent. */
export class ReceiptDamaged extends Error {}

async function readKept(t: Transaction, id: string): Promise<FinanceTransaction> {
  const stored = await read(t, 'transactions', FinanceTransactionSchema, id);
  if (!stored || stored.deletedAt) throw new LedgerError('gone');
  return stored;
}

/** Deleted transactions count: they can be restored. */
async function isUsed(fileId: string): Promise<boolean> {
  const found = await getDocs(query(inFinance('transactions'), where('receipt.fileId', '==', fileId), limit(1)));
  return !found.empty;
}

async function trashUnused(drive: DriveClient, fileId: string): Promise<void> {
  if (!(await isUsed(fileId))) await drive.trash(fileId);
}

type Content = { bytes: Uint8Array<ArrayBuffer>; sha256: string };

/** Sends the file, unless the folder has it already (RF-HUB-14). */
async function store(drive: DriveClient, tx: FinanceTransaction, { bytes, sha256 }: Content): Promise<DriveFile> {
  const folder = await resolveFolder(drive, receiptFolder(tx));
  const copy = await drive.findCopy(folder, sha256);
  if (copy && isWhole(copy, sha256, bytes.byteLength)) return copy;
  const file = await drive.upload({ folder, name: receiptName(tx), mimeType: MIME_TYPE, sha256, bytes });
  if (isWhole(file, sha256, bytes.byteLength)) return file;
  await drive.trash(file.id).catch(() => undefined);
  throw new ReceiptDamaged();
}

/** Call it straight from a click: it can open the window of Google. Returns the id of the file. */
export async function attachReceipt(id: string, shown: FinanceTransaction, content: Content): Promise<string> {
  const drive = await openDrive();
  const file = await store(drive, shown, content);
  const { uploadedAt, ...receipt }: FinanceReceipt = FinanceReceiptSchema.parse({
    fileId: file.id,
    webViewLink: file.webViewLink,
    mimeType: MIME_TYPE,
    sha256: content.sha256,
    name: file.name,
    sizeBytes: content.bytes.byteLength,
    uploadedAt: new Date().toISOString(),
    source: 'file',
  });
  try {
    await run(async (t) => {
      const stored = await readKept(t, id);
      // The answer to this same change was lost.
      if (stored.receipt?.fileId === file.id) return;
      if (stored.receipt || stored.receiptPending) throw new LedgerError('receiptExists');
      if (!takesReceipt(stored)) throw new LedgerError('changedMeanwhile');
      t.update(doc(inFinance('transactions'), id), {
        receipt: { ...receipt, uploadedAt: Timestamp.fromDate(new Date(uploadedAt)) },
        ...stamp(),
      });
    });
  } catch (error) {
    // Refused for good. After a failure of the connection the file stays: the reference may have been written.
    if (error instanceof LedgerError) await trashUnused(drive, file.id).catch(() => undefined);
    throw error;
  }
  return file.id;
}

/**
 * "Remover fatura": out of the transaction, and to the trash of the Drive. One that still waits on a phone is thrown
 * away there. False when the file could not be moved to the trash. Call it straight from a click.
 */
export async function removeReceipt(id: string, { receipt }: FinanceTransaction): Promise<boolean> {
  const drive = receipt && (await openDrive());
  // Before anything changes: without an answer from the Drive, the file would be left there.
  const state = drive && (await drive.stateOf(receipt.fileId));
  await run(async (t) => {
    const stored = await readKept(t, id);
    // Attached or sent by another device after the owner decided.
    if (stored.receipt && stored.receipt.fileId !== receipt?.fileId) throw new LedgerError('receiptChanged');
    if (!stored.receipt && !stored.receiptPending) return;
    t.update(doc(inFinance('transactions'), id), { receipt: deleteField(), receiptPending: deleteField(), ...stamp() });
  });
  if (!drive || !receipt || state !== 'usable') return true;
  return trashUnused(drive, receipt.fileId).then(
    () => true,
    () => false,
  );
}
