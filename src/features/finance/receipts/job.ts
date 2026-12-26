// What is happening to the receipt of each transaction. It goes on when the owner closes the transaction, and a notice
// says how it ended.
import { useEffect, useSyncExternalStore } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { forgetToken, prepareDrive } from '../../../core/drive/access.ts';
import { oneTransaction } from '../data/finance.ts';
import { attachReceipt, removeReceipt } from '../data/receiptWrites.ts';
import { prepareReceipt, type ReceiptFile } from './prepare.ts';
import { attachFailed, NOT_TRASHED, prepareFailed, removeFailed } from './texts.ts';

export type ReceiptJob =
  | { step: 'preparing' | 'removing' }
  /** `error`: why it was not sent. The file is still here to try again. */
  | { step: 'ready'; file: ReceiptFile; error?: string }
  | { step: 'sending'; file: ReceiptFile }
  | { step: 'failed'; reason: string };

const jobs = new Map<string, ReceiptJob>();
const listeners = new Set<() => void>();
/** Transactions that are open. */
const open = new Set<string>();

function set(id: string, job: ReceiptJob | undefined): void {
  if (job) jobs.set(id, job);
  else jobs.delete(id);
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const isWorking = (id: string) => {
  const step = jobs.get(id)?.step;
  return step === 'preparing' || step === 'sending' || step === 'removing';
};

export function useReceiptJob(id: string): ReceiptJob | undefined {
  useEffect(() => {
    open.add(id);
    return () => {
      open.delete(id);
      // A file that was chosen and not sent is forgotten, unless the same transaction is back at once.
      setTimeout(() => {
        if (!open.has(id) && !isWorking(id)) set(id, undefined);
      });
    };
  }, [id]);
  return useSyncExternalStore(subscribe, () => jobs.get(id));
}

/** The page that is open says it by itself. */
const tell = (id: string, text: string) => {
  if (!open.has(id)) showNotice(text);
};

/** Waits for the local copy to have the change: until then the page would show what was before. */
function untilShown(id: string, isThere: (tx: FinanceTransaction) => boolean): Promise<void> {
  const store = oneTransaction(id);
  return new Promise((resolve) => {
    const end = () => {
      clearTimeout(timer);
      stop();
      resolve();
    };
    const look = () => {
      const { data, failed } = store.get();
      if (failed || data === null || (data && isThere(data))) end();
    };
    const timer = setTimeout(end, 5_000);
    const stop = store.subscribe(look);
    look();
  });
}

export async function chooseReceipt(id: string, files: File[]): Promise<void> {
  if (files.length === 0 || isWorking(id)) return;
  set(id, { step: 'preparing' });
  // Now, so that the window of Google can open at the click that sends.
  prepareDrive().catch(() => undefined);
  try {
    const file = await prepareReceipt(files);
    set(id, open.has(id) ? { step: 'ready', file } : undefined);
  } catch (error) {
    set(id, open.has(id) ? { step: 'failed', reason: prepareFailed(error) } : undefined);
  }
}

export const cancelReceipt = (id: string): void => {
  if (!isWorking(id)) set(id, undefined);
};

/** Straight from a click. */
export async function sendReceipt(id: string, tx: FinanceTransaction): Promise<void> {
  const job = jobs.get(id);
  if (job?.step !== 'ready') return;
  const { file } = job;
  set(id, { step: 'sending', file });
  try {
    const fileId = await attachReceipt(id, tx, file);
    await untilShown(id, ({ receipt }) => receipt?.fileId === fileId);
    set(id, undefined);
    tell(id, 'Fatura guardada no Google Drive.');
  } catch (error) {
    forgetToken(error);
    const { reason, canRetry } = attachFailed(error);
    set(id, canRetry ? { step: 'ready', file, error: reason } : { step: 'failed', reason });
    tell(id, reason);
  }
}

/** Straight from a click. */
export async function dropReceipt(id: string, tx: FinanceTransaction): Promise<void> {
  if (isWorking(id)) return;
  set(id, { step: 'removing' });
  try {
    const isTrashed = await removeReceipt(id, tx);
    await untilShown(id, ({ receipt, receiptPending }) => !receipt && !receiptPending);
    set(id, isTrashed ? undefined : { step: 'failed', reason: NOT_TRASHED });
    tell(id, isTrashed ? 'Fatura removida.' : NOT_TRASHED);
  } catch (error) {
    forgetToken(error);
    const reason = removeFailed(error);
    set(id, { step: 'failed', reason });
    tell(id, reason);
  }
}
