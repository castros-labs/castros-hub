// The folders of the apps, created when they are needed (RF-HUB-12). Their ids are shared through
// system/settings.driveFolders: they are never searched by name. The same rules as drive_folder_tree.dart.
import { doc, getDoc, runTransaction, serverTimestamp, type DocumentData } from 'firebase/firestore/lite';
import { DriveFoldersSchema } from '../../contracts/index.ts';
import { firebaseApp, usingEmulators } from '../firebase/app.ts';
import { getServerDb } from '../firebase/firestoreLite.ts';
import { DriveError, type DriveClient } from './client.ts';

/** The same Drive has the files of both projects. */
const ROOT_NAME = firebaseApp.options.projectId === 'castros-labs-prod' && !usingEmulators ? "castro's labs" : "castro's labs (dev)";
/** Path of the top folder. */
const ROOT = '';
const ATTEMPTS = 3;

const settings = () => doc(getServerDb(), 'system', 'settings');

/** What breaks the contract is not used: a new folder is created. */
function idIn(data: DocumentData | undefined, path: string): string | undefined {
  const stored = DriveFoldersSchema.safeParse(data?.driveFolders);
  if (!stored.success) return undefined;
  if (path === ROOT) return stored.data.root;
  return Object.hasOwn(stored.data.byPath, path) ? stored.data.byPath[path] : undefined;
}

/** The id stored for the path, or a new one when there is none or it is still `instead`. */
async function reserve(drive: DriveClient, path: string, instead?: string): Promise<string> {
  const fresh = await drive.newId();
  return runTransaction(getServerDb(), async (transaction) => {
    const data = (await transaction.get(settings())).data();
    const stored = idIn(data, path);
    if (stored && stored !== instead) return stored;
    const hasPaths = data?.driveFolders !== undefined;
    transaction.set(
      settings(),
      {
        driveFolders: {
          ...(path === ROOT && { root: fresh }),
          // An empty map would erase the ids of the others.
          ...(path !== ROOT ? { byPath: { [path]: fresh } } : !hasPaths && { byPath: {} }),
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    return fresh;
  });
}

/**
 * The id is stored before the folder exists. Two devices then create the same folder, and Google refuses the second;
 * and a creation whose answer was lost is found on the next attempt.
 */
async function ensure(drive: DriveClient, path: string, name: string, parent?: string): Promise<string> {
  let id = await reserve(drive, path);
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const state = await drive.stateOf(id);
    if (state === 'usable') return id;
    if (state === 'missing') {
      if (await drive.createFolder(id, name, parent)) return id;
      // Created by another device at this moment, or deleted for good: then the id cannot come back.
      if ((await drive.stateOf(id)) === 'usable') return id;
    }
    id = await reserve(drive, path, id);
  }
  throw new DriveError('transient');
}

/** Id of the folder, such as `Backups`, when there is one already. */
export async function findFolder(drive: DriveClient, path: string): Promise<string | undefined> {
  const id = idIn((await getDoc(settings())).data(), path);
  return id && (await drive.stateOf(id)) === 'usable' ? id : undefined;
}

/** Id of the folder, created if it is missing or in the trash. */
export async function resolveFolder(drive: DriveClient, path: string): Promise<string> {
  const known = await findFolder(drive, path);
  if (known) return known;
  // One of them is missing: from the top, each level is checked or created.
  let parent = await ensure(drive, ROOT, ROOT_NAME);
  const names = path.split('/');
  for (const [level, name] of names.entries()) parent = await ensure(drive, names.slice(0, level + 1).join('/'), name, parent);
  return parent;
}
