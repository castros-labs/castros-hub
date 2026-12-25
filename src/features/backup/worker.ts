import type { BackupDocument, BackupHeader, BackupProblem } from '../../domain/backup/file.ts';

export type Question =
  | { kind: 'pack'; documents: BackupDocument[]; project: string; createdAt: Date }
  | { kind: 'check'; bytes: Uint8Array<ArrayBuffer> };

export type Checked = { kind: 'valid'; header: BackupHeader; unknown: string[] } | { kind: 'invalid'; problem: BackupProblem };
export type Packed = { kind: 'packed'; bytes: Uint8Array<ArrayBuffer>; sha256: string };
export type Answer = Packed | Checked | { kind: 'failed' };

/** One worker per question: a backup is rare, and this gives the memory back. */
function ask(question: Question): Promise<Answer> {
  const worker = new Worker(new URL('./backup.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Answer>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Answer>) => resolve(data);
    worker.onerror = () => reject(new Error('backup worker'));
    worker.postMessage(question);
  }).finally(() => worker.terminate());
}

export async function pack(documents: BackupDocument[], project: string, createdAt: Date): Promise<Packed> {
  const answer = await ask({ kind: 'pack', documents, project, createdAt });
  if (answer.kind !== 'packed') throw new Error('backup not packed');
  return answer;
}

export async function check(bytes: Uint8Array<ArrayBuffer>): Promise<Checked> {
  const answer = await ask({ kind: 'check', bytes });
  if (answer.kind !== 'valid' && answer.kind !== 'invalid') throw new Error('backup not checked');
  return answer;
}
