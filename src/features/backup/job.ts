// "Guardar no Drive" and "Descarregar" (RF-HUB-34). It goes on when the owner opens another page of the Hub.
import { FirebaseError } from 'firebase/app';
import { useSyncExternalStore } from 'react';
import { download } from '../../core/download.ts';
import { forgetToken, openDrive } from '../../core/drive/access.ts';
import { isWhole, MAX_UPLOAD_BYTES } from '../../core/drive/client.ts';
import { resolveFolder } from '../../core/drive/folders.ts';
import { driveText, TRY_AGAIN } from '../../core/drive/texts.ts';
import { firebaseApp } from '../../core/firebase/app.ts';
import { formatTime, lisbonDate } from '../../core/i18n/format.ts';
import { backupName } from '../../domain/backup/file.ts';
import { UnsupportedValue } from '../../domain/backup/values.ts';
import { saveDownload, saveUpload } from './dates.ts';
import { ChangedWhileReading, readEverything } from './read.ts';
import { pack } from './worker.ts';

export const BACKUPS_FOLDER = 'Backups';
const MIME_TYPE = 'application/gzip';

export type Destination = 'drive' | 'download';
export type BackupJob =
  | { step: 'authorizing' | 'packing' | 'uploading' }
  | { step: 'reading'; documents: number }
  | { step: 'done'; to: Destination; name: string; documents: number; sizeBytes: number; isDateSaved: boolean }
  | { step: 'failed'; reason: string };

/** Google has something else than what was sent, or the file does not fit in one call. */
class UploadError extends Error {
  readonly problem: 'different' | 'tooBig';
  constructor(problem: 'different' | 'tooBig') {
    super(problem);
    this.problem = problem;
  }
}

let job: BackupJob | null = null;
const listeners = new Set<() => void>();

function set(next: BackupJob): void {
  job = next;
  for (const listener of listeners) listener();
}

export const useBackupJob = (): BackupJob | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => job,
  );

export const isRunning = (state: BackupJob | null): boolean => state !== null && state.step !== 'done' && state.step !== 'failed';

function reasonOf(error: unknown): string {
  if (error instanceof ChangedWhileReading) {
    return 'Os dados mudaram durante a leitura. Espere que os telemóveis acabem de sincronizar e tente de novo.';
  }
  if (error instanceof UnsupportedValue) return 'Há um registo com dados que a cópia não sabe guardar.';
  if (error instanceof UploadError) {
    return error.problem === 'tooBig'
      ? 'A cópia tem mais de 5 MB, demasiado para este envio. Use «Descarregar».'
      : 'O ficheiro chegou ao Google Drive diferente do que foi enviado. Apague-o e tente de novo.';
  }
  if (error instanceof FirebaseError && error.code === 'permission-denied') {
    return 'O Firestore recusou a leitura de uma parte dos dados. A cópia não foi feita.';
  }
  return driveText(error) ?? `Não foi possível ler todos os dados. ${TRY_AGAIN}`;
}

async function run(to: Destination): Promise<BackupJob> {
  // First of all: the window of Google only opens right after the click.
  if (to === 'drive') set({ step: 'authorizing' });
  const drive = to === 'drive' ? await openDrive() : undefined;

  set({ step: 'reading', documents: 0 });
  const startedAt = new Date();
  const documents = await readEverything((count) => set({ step: 'reading', documents: count }));
  set({ step: 'packing' });
  const { bytes, sha256 } = await pack(documents, firebaseApp.options.projectId ?? '', startedAt);
  const name = backupName(lisbonDate(startedAt), formatTime(startedAt));
  const sizeBytes = bytes.byteLength;

  let saveDate = saveDownload;
  if (drive) {
    if (sizeBytes > MAX_UPLOAD_BYTES) throw new UploadError('tooBig');
    set({ step: 'uploading' });
    const folder = await resolveFolder(drive, BACKUPS_FOLDER);
    const file = await drive.upload({ folder, name, mimeType: MIME_TYPE, sha256, bytes });
    if (!isWhole(file, sha256, sizeBytes)) throw new UploadError('different');
    saveDate = () => saveUpload(file, MIME_TYPE, sha256, sizeBytes);
  } else {
    download(name, MIME_TYPE, bytes);
  }
  const isDateSaved = await saveDate().then(
    () => true,
    () => false,
  );
  return { step: 'done', to, name, documents: documents.length, sizeBytes, isDateSaved };
}

export function startBackup(to: Destination): void {
  if (isRunning(job)) return;
  void run(to)
    .catch((error: unknown): BackupJob => {
      forgetToken(error);
      return { step: 'failed', reason: reasonOf(error) };
    })
    .then(set);
}
