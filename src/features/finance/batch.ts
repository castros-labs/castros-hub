// A change in many transactions, one at a time: they write to the same summary of the month, and one that another device
// changed stays as it is without stopping the others (RF-FIN-26, 88).
import { useEffect, useRef, useState } from 'react';
import { LedgerError, type LedgerIssue } from '../../domain/finance/record.ts';

export type Progress = { done: number; total: number };

export type Batch<T> = {
  changed: T[];
  /** Not the ones that were shown any more: another device changed or deleted them. */
  skipped: number;
  /** Not reached. The first one may have been written, if the answer was lost. */
  left: T[];
  /** What stopped it, when it was not the owner. */
  failure?: unknown;
};

const MEANWHILE: ReadonlySet<LedgerIssue> = new Set<LedgerIssue>(['gone', 'changedMeanwhile', 'readOnly']);

export function useBatch() {
  const [progress, setProgress] = useState<Progress>();
  const isStopped = useRef(false);

  useEffect(() => {
    isStopped.current = false;
    // Leaving the page stops it after the one that is being written.
    return () => {
      isStopped.current = true;
    };
  }, []);

  /** `work` says if it changed something. `first` runs before anything, and when it fails nothing is changed. */
  const run = async <T>(items: readonly T[], work: (item: T) => Promise<boolean>, first?: () => Promise<unknown>): Promise<Batch<T>> => {
    const total = items.length;
    const changed: T[] = [];
    let done = 0;
    let failure: unknown;
    isStopped.current = false;
    setProgress({ done, total });
    try {
      await first?.();
      for (const item of items) {
        if (isStopped.current) break;
        try {
          if (await work(item)) changed.push(item);
        } catch (error) {
          if (!(error instanceof LedgerError && MEANWHILE.has(error.issue))) {
            failure = error;
            break;
          }
        }
        done += 1;
        setProgress({ done, total });
      }
    } finally {
      setProgress(undefined);
    }
    return { changed, skipped: done - changed.length, left: items.slice(done), failure };
  };

  const stop = () => {
    isStopped.current = true;
  };
  return { progress, run, stop };
}
