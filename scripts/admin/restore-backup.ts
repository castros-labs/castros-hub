// RF-HUB-36 · runbook RB-05. Writes a backup of the Hub into an EMPTY project, with the same ids and timestamps.
// The rules forbid this on purpose (audit, bridge events and catalog versions are immutable), so it needs the Admin SDK.
//
//   node scripts/admin/restore-backup.ts --file 2026-12-25-1830.json.gz --project castros-labs-dev
//   node scripts/admin/restore-backup.ts --file 2026-12-25-1830.json.gz --emulator
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { collectionOf } from '../../src/domain/backup/collections.ts';
import { BackupError, unknownCollections, unpackBackup, type Backup, type BackupProblem } from '../../src/domain/backup/file.ts';
import { decodeMap, type Factory } from '../../src/domain/backup/values.ts';
import { audit, connect, fail } from './admin.ts';

const PROBLEMS: Record<BackupProblem, string> = {
  damaged: 'The file is damaged. Use another backup.',
  notBackup: 'This is not a backup of the Hub.',
  encrypted: 'Encrypted backups are not supported yet (R5).',
  newer: 'The backup was made by a newer version of the Hub. Update this repository.',
  counts: 'The documents do not match the counts in the header. Use another backup.',
};
/** A new project has these two before any restore: the claim of the owner is audited, and the Hub writes settings. */
const MAY_EXIST = ['audit', 'system'];
/** Of the project of the backup: another one has its own folders, and no backup yet. */
const OF_THE_PROJECT = ['driveFolders', 'lastBackupAt', 'lastBackupFile', 'lastDownloadAt'];

const { values } = parseArgs({
  options: {
    file: { type: 'string' },
    project: { type: 'string' },
    emulator: { type: 'boolean', default: false },
  },
});

async function open(path: string): Promise<Backup> {
  const bytes = await readFile(path).catch(() => fail(`Could not read ${path}.`));
  return unpackBackup(new Uint8Array(bytes)).catch((error: unknown) => {
    if (error instanceof BackupError) fail(PROBLEMS[error.problem]);
    throw error;
  });
}

async function confirm(projectId: string): Promise<void> {
  if (!process.stdin.isTTY) fail(`${projectId} is production: run this in a terminal, to confirm it.`);
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(`This writes to PRODUCTION. Type ${projectId} to go on: `);
  terminal.close();
  if (answer.trim() !== projectId) fail('Not confirmed. Nothing was written.');
}

if (!values.file) fail('--file is required.');
if (values.project === 'castros-labs-public') fail('Backups of the Hub are not of the public project.');
const backup = await open(values.file);
const { header, documents } = backup;
console.log(`Backup of ${header.project}, ${header.createdAt}: ${documents.length} documents.`);
for (const name of unknownCollections(backup)) console.warn(`! Unknown collection, restored anyway: ${name}`);

const { projectId } = connect(values.project, values.emulator);
const db = getFirestore();

const existing = (await db.listCollections()).map(({ id }) => id).filter((id) => !MAY_EXIST.includes(id));
if (existing.length > 0) {
  fail(`${projectId} is not empty (${existing.join(', ')}). Nothing was written. To empty it, see RB-05.`);
}
if (projectId === 'castros-labs-prod') await confirm(projectId);

const make: Factory = {
  timestamp: (seconds, nanoseconds) => new Timestamp(seconds, nanoseconds),
  reference: (path) => db.doc(path),
  bytes: (base64) => Buffer.from(base64, 'base64'),
};

const writer = db.bulkWriter();
let failed = 0;
for (const { path, data } of documents) {
  const document = decodeMap(data, make);
  if (path === 'system/settings' && projectId !== header.project) for (const field of OF_THE_PROJECT) delete document[field];
  // A phone or a browser that kept its copy would only ask for what changed since then, and miss what went back.
  if (path === 'finance/main') document.lastDeletionAt = FieldValue.serverTimestamp();
  writer.set(db.doc(path), document).catch(() => (failed += 1));
}
await writer.close();
if (failed > 0) fail(`${failed} documents were not written. Empty the project (RB-05) and run this again.`);

/** What is there now, counted by the server. */
async function countRestored(): Promise<Map<string, number>> {
  const found = new Map<string, number>();
  const parents = new Set(documents.map(({ path }) => path.slice(0, path.lastIndexOf('/'))));
  for (const parent of parents) {
    const { count } = (await db.collection(parent).count().get()).data();
    const name = collectionOf(`${parent}/x`);
    found.set(name, (found.get(name) ?? 0) + count);
  }
  return found;
}

const restored = await countRestored();
let differences = 0;
for (const [name, count] of Object.entries(header.counts)) {
  if (count === 0) continue;
  const now = restored.get(name) ?? 0;
  // The entries that were there before stay.
  const isRight = MAY_EXIST.includes(name.split('/')[0] ?? '') ? now >= count : now === count;
  if (!isRight) differences += 1;
  console.log(`${isRight ? '✓' : '✗'} ${name}: ${now} of ${count}`);
}
if (differences > 0) fail('The project does not have every document. Empty it (RB-05) and run this again.');

await audit('restore', 'system/settings', `Cópia de ${header.createdAt.slice(0, 10)} reposta: ${documents.length} documentos`);
console.log(`✓ ${projectId}: ${documents.length} documents restored.`);
console.log('  Next: give the owner claim in this project if it is a new one (RB-01), and delete the temporary key.');
