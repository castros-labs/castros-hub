// When the last backups were made: system/settings (firestore-schema.md).
import { doc, onSnapshot, type DocumentSnapshot, type Timestamp } from 'firebase/firestore';
import { doc as serverDoc, serverTimestamp, setDoc, Timestamp as ServerTimestamp } from 'firebase/firestore/lite';
import type { DriveFile } from '../../core/drive/client.ts';
import { getDb } from '../../core/firebase/firestore.ts';
import { getServerDb } from '../../core/firebase/firestoreLite.ts';
import { trackWrite } from '../../core/firebase/pendingWrites.ts';
import { liveStore } from '../../core/live.ts';

export type BackupDates = { drive: Date | null; download: Date | null };

function dateIn(snapshot: DocumentSnapshot, field: string): Date | null {
  const value = snapshot.get(field) as Timestamp | undefined;
  return typeof value?.toDate === 'function' ? value.toDate() : null;
}

export const backupDates = liveStore<BackupDates>((next, fail) =>
  onSnapshot(
    doc(getDb(), 'system', 'settings'),
    (snapshot) => {
      // The local copy may not have it yet: that would look like "never".
      if (!snapshot.exists() && snapshot.metadata.fromCache) return;
      next({ drive: dateIn(snapshot, 'lastBackupAt'), download: dateIn(snapshot, 'lastDownloadAt') });
    },
    fail,
  ),
);

/** The most recent of the two. */
export function lastBackup({ drive, download }: BackupDates): { at: Date; where: 'drive' | 'download' } | null {
  if (drive && (!download || drive >= download)) return { at: drive, where: 'drive' };
  return download && { at: download, where: 'download' };
}

const save = (fields: Record<string, unknown>): Promise<void> =>
  trackWrite(setDoc(serverDoc(getServerDb(), 'system', 'settings'), { ...fields, updatedAt: serverTimestamp() }, { merge: true }));

export const saveDownload = (): Promise<void> => save({ lastDownloadAt: serverTimestamp() });

export const saveUpload = (file: DriveFile, mimeType: string, sha256: string, sizeBytes: number): Promise<void> =>
  save({
    lastBackupAt: serverTimestamp(),
    lastBackupFile: {
      fileId: file.id,
      webViewLink: file.webViewLink,
      mimeType,
      sha256,
      name: file.name,
      sizeBytes,
      uploadedAt: ServerTimestamp.now(),
    },
  });
