// The slow part of a backup, away from the page: JSON, gzip and SHA-256 (RF-HUB-33).
import { sha256Of } from '../../core/hash.ts';
import { BackupError, buildBackup, packBackup, unknownCollections, unpackBackup } from '../../domain/backup/file.ts';
import type { Answer, Question } from './worker.ts';

async function answer(question: Question): Promise<Answer> {
  if (question.kind === 'pack') {
    const bytes = await packBackup(buildBackup(question.documents, question.project, question.createdAt));
    return { kind: 'packed', bytes, sha256: await sha256Of(bytes) };
  }
  try {
    const backup = await unpackBackup(question.bytes);
    return { kind: 'valid', header: backup.header, unknown: unknownCollections(backup) };
  } catch (error) {
    if (error instanceof BackupError) return { kind: 'invalid', problem: error.problem };
    throw error;
  }
}

self.onmessage = ({ data }: MessageEvent<Question>) => {
  void answer(data)
    .catch((): Answer => ({ kind: 'failed' }))
    .then((result) => self.postMessage(result, { transfer: result.kind === 'packed' ? [result.bytes.buffer] : [] }));
};
