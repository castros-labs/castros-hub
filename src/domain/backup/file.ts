// The backup file: gzip of a JSON with a header and every document (docs/06-operations/backups.md).
// Written and verified by the Hub, restored by scripts/admin/restore-backup.ts.
import { z } from 'zod';
import { collectionOf, COLLECTIONS, DOCUMENTS, isKnownCollection } from './collections.ts';
import { decodeMap, isDocumentPath, UnsupportedValue, type Factory, type JsonMap } from './values.ts';

export const BACKUP_FORMAT = 'castros-backup';
export const BACKUP_VERSION = 1;

export type BackupDocument = { path: string; data: JsonMap };

const HeaderSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.int().min(1),
  createdAt: z.iso.datetime(),
  project: z.string().min(1),
  /** Documents of each collection, also the empty ones: they were read. */
  counts: z.record(z.string(), z.int().min(0)),
});
export type BackupHeader = z.infer<typeof HeaderSchema>;

const FileSchema = z.object({
  header: HeaderSchema,
  documents: z.array(z.object({ path: z.string().refine(isDocumentPath), data: z.record(z.string(), z.json()) })),
});

export type Backup = { header: BackupHeader; documents: BackupDocument[] };

export type BackupProblem =
  /** Cut or changed: it does not decompress, or it is not what the Hub writes. */
  | 'damaged'
  | 'notBackup'
  /** Written with a passphrase, which arrives in R5. */
  | 'encrypted'
  /** Written by a later version of the Hub. */
  | 'newer'
  /** The documents are not the ones the header says. */
  | 'counts';

export class BackupError extends Error {
  readonly problem: BackupProblem;
  constructor(problem: BackupProblem) {
    super(problem);
    this.problem = problem;
  }
}

function countDocuments(documents: readonly BackupDocument[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { path } of documents) counts.set(collectionOf(path), (counts.get(collectionOf(path)) ?? 0) + 1);
  return counts;
}

export function buildBackup(documents: BackupDocument[], project: string, createdAt: Date): Backup {
  const counts = countDocuments(documents);
  for (const name of [...DOCUMENTS.map(collectionOf), ...COLLECTIONS]) if (!counts.has(name)) counts.set(name, 0);
  return {
    header: {
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_VERSION,
      createdAt: createdAt.toISOString(),
      project,
      counts: Object.fromEntries([...counts].sort(([a], [b]) => (a < b ? -1 : 1))),
    },
    documents,
  };
}

/** "2026-12-25-1830.json.gz", from the Lisbon date and time. */
export const backupName = (date: string, time: string): string => `${date}-${time.replace(':', '')}.json.gz`;

async function through(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

export const packBackup = (backup: Backup): Promise<Uint8Array<ArrayBuffer>> =>
  through(new TextEncoder().encode(JSON.stringify(backup)), new CompressionStream('gzip'));

const startsWith = (bytes: Uint8Array, start: readonly number[]) => start.every((byte, index) => bytes[index] === byte);
const ENCRYPTED = [...'CLB1'].map((letter) => letter.charCodeAt(0));
const GZIP = [0x1f, 0x8b];

/** Makes nothing: only to see that every tag can be read. */
const nothing: Factory = { timestamp: () => null, reference: () => null, bytes: () => null };

function check(json: unknown): Backup {
  const header = (json as { header?: { format?: unknown; schemaVersion?: unknown } } | null)?.header;
  if (header?.format !== BACKUP_FORMAT) throw new BackupError('notBackup');
  if (typeof header.schemaVersion === 'number' && header.schemaVersion > BACKUP_VERSION) throw new BackupError('newer');
  const file = FileSchema.safeParse(json);
  if (!file.success) throw new BackupError('damaged');
  const { documents } = file.data;
  try {
    for (const { data } of documents) decodeMap(data, nothing);
  } catch (error) {
    if (error instanceof UnsupportedValue) throw new BackupError('damaged');
    throw error;
  }
  const found = countDocuments(documents);
  const expected = Object.entries(file.data.header.counts);
  const isSame = expected.every(([name, count]) => (found.get(name) ?? 0) === count) && [...found.keys()].every((name) => Object.hasOwn(file.data.header.counts, name));
  if (!isSame || new Set(documents.map(({ path }) => path)).size !== documents.length) throw new BackupError('counts');
  return file.data;
}

/** The backup in a file, checked from end to end. gzip has its own checksum, so one changed byte is noticed. */
export async function unpackBackup(bytes: Uint8Array<ArrayBuffer>): Promise<Backup> {
  if (startsWith(bytes, ENCRYPTED)) throw new BackupError('encrypted');
  if (!startsWith(bytes, GZIP)) throw new BackupError('notBackup');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await through(bytes, new DecompressionStream('gzip')));
  } catch {
    throw new BackupError('damaged');
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BackupError('notBackup');
  }
  return check(json);
}

/** Collections that this version does not know. They are restored, but a new backup would not have them. */
export const unknownCollections = ({ header }: Backup): string[] => Object.keys(header.counts).filter((name) => !isKnownCollection(name));
