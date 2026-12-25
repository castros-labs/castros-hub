// "Guardar no Drive" and "Descarregar" (RF-HUB-34). It goes on when the owner opens another page of the Hub.
import { FirebaseError } from 'firebase/app';
import { useSyncExternalStore } from 'react';
import { DriveAccessError, forgetToken, openDrive } from '../../core/drive/access.ts';
import { DriveError, MAX_UPLOAD_BYTES } from '../../core/drive/client.ts';
import { resolveFolder } from '../../core/drive/folders.ts';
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

const TRY_AGAIN = 'Verifique a ligação e tente de novo.';

/** What to tell the owner about something that failed with Google Drive. */
export function driveText(error: unknown): string | undefined {
  if (error instanceof DriveAccessError) {
    switch (error.problem) {
      case 'denied':
        return 'Sem autorização para usar o Google Drive.';
      case 'blocked':
        return 'O browser bloqueou a janela da Google. Permita janelas pop-up para o Hub e tente de novo.';
      case 'unavailable':
        return `Não foi possível falar com a Google. ${TRY_AGAIN}`;
      case 'otherAccount':
        return 'Escolheu outra conta Google. Use a mesma com que entrou no Hub.';
    }
  }
  if (error instanceof DriveError) {
    switch (error.failure) {
      case 'transient':
        return `O Google Drive não respondeu. ${TRY_AGAIN}`;
      case 'unauthorized':
        return 'A autorização do Google Drive terminou. Tente de novo.';
      case 'quota':
        return 'O Google Drive está cheio.';
      case 'disabled':
        return 'A Google Drive API não está ativa neste projeto.';
      case 'rejected':
        return 'O Google Drive recusou o pedido.';
    }
  }
  return undefined;
}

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

function download(name: string, bytes: Uint8Array<ArrayBuffer>): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: MIME_TYPE }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The browser may still be reading it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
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
    // Google can take a moment to have the checksum; it always has the size.
    const isWhole = file.sha256Checksum ? file.sha256Checksum === sha256 : Number(file.size) === sizeBytes;
    if (!isWhole) throw new UploadError('different');
    saveDate = () => saveUpload(file, MIME_TYPE, sha256, sizeBytes);
  } else {
    download(name, bytes);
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
