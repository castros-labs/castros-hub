import { driveText, TRY_AGAIN } from '../../../core/drive/texts.ts';
import { LedgerError } from '../../../domain/finance/record.ts';
import { ReceiptDamaged } from '../data/receiptWrites.ts';
import { errorText } from '../transactions/ledger.ts';
import { FileRefused, type FileProblem } from './prepare.ts';

const PROBLEMS: Record<FileProblem, string> = {
  unreadable: 'Não foi possível abrir este ficheiro. Escolha um PDF ou uma fotografia JPEG ou PNG.',
  heic: 'Este browser não abre fotografias HEIC do iPhone. Escolha um JPEG ou um PDF.',
  tooBig: 'O PDF tem mais de 5 MB. Escolha um mais pequeno.',
  tooMany: 'São fotografias a mais. Escolha até 5.',
  mixed: 'Escolha um só PDF, ou até 5 fotografias.',
};

export const NOT_TRASHED = 'A fatura saiu do movimento, mas o ficheiro ficou no Google Drive. Pode apagá-lo lá.';

export const prepareFailed = (error: unknown): string => PROBLEMS[error instanceof FileRefused ? error.problem : 'unreadable'];

/** Sending the same file again does not help when it was the transaction that changed. */
export function attachFailed(error: unknown): { reason: string; canRetry: boolean } {
  if (error instanceof LedgerError) return { reason: errorText(error), canRetry: false };
  if (error instanceof ReceiptDamaged) {
    return { reason: 'O ficheiro chegou ao Google Drive diferente do que foi enviado. Tente de novo.', canRetry: true };
  }
  return { reason: driveText(error) ?? `A fatura não foi guardada. ${TRY_AGAIN}`, canRetry: true };
}

export const removeFailed = (error: unknown): string =>
  error instanceof LedgerError ? errorText(error) : (driveText(error) ?? `A fatura não foi removida. ${TRY_AGAIN}`);
