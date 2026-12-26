// The calls of Drive API v3 that the Hub needs, with the scope `drive.file`: it only sees what the apps created
// (RF-HUB-11). The same rules as packages/castros_core/lib/src/drive/drive_client.dart.
import { usingEmulators } from '../firebase/app.ts';

export type DriveFailure =
  /** Worth trying again: no connection, too many requests or an error of the server. */
  | 'transient'
  /** The token is not accepted: expired, or the owner took the permission back. */
  | 'unauthorized'
  /** The owner's Drive is full. */
  | 'quota'
  /** The Drive API is not enabled in the Google Cloud project. */
  | 'disabled'
  /** Google will not accept it, however many times it is sent. */
  | 'rejected';

export class DriveError extends Error {
  readonly failure: DriveFailure;
  readonly status: number | undefined;
  constructor(failure: DriveFailure, status?: number) {
    super(`Drive: ${failure} ${status ?? ''}`);
    this.failure = failure;
    this.status = status;
  }
}

export type DriveFile = {
  id: string;
  name: string;
  webViewLink: string;
  /** Of the content that Google has. */
  sha256Checksum?: string;
  /** Bytes, as text. */
  size?: string;
  createdTime: string;
};

/** Google can take a moment to have the checksum; it always has the size. */
export const isWhole = (file: DriveFile, sha256: string, sizeBytes: number): boolean =>
  file.sha256Checksum ? file.sha256Checksum === sha256 : Number(file.size) === sizeBytes;

export type DriveItemState = 'usable' | 'trashed' | 'missing';

/** A pretend Drive on the PC, only for builds that use the emulators. */
export const EMULATED_DRIVE = 'http://127.0.0.1:9250';
const HOST = usingEmulators ? EMULATED_DRIVE : 'https://www.googleapis.com';

/** Google asks for another kind of upload above this. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const FIELDS = 'id,name,webViewLink,sha256Checksum,size,createdTime';
const TIMEOUT_MS = 60_000;
const WAITS_MS = [1_000, 3_000];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** https://developers.google.com/workspace/drive/api/guides/handle-errors */
function failureOf(status: number, body: unknown): DriveFailure {
  if (status === 401) return 'unauthorized';
  if (status === 408 || status === 429 || status >= 500) return 'transient';
  if (status !== 403) return 'rejected';
  switch ((body as { error?: { errors?: { reason?: string }[] } } | null)?.error?.errors?.[0]?.reason) {
    case 'rateLimitExceeded':
    case 'userRateLimitExceeded':
    case 'dailyLimitExceeded':
      return 'transient';
    case 'storageQuotaExceeded':
      return 'quota';
    case 'accessNotConfigured':
      return 'disabled';
    case 'insufficientPermissions':
      return 'unauthorized';
    default:
      return 'rejected';
  }
}

type Call = { method?: 'GET' | 'POST' | 'PATCH'; query?: Record<string, string>; body?: BodyInit; type?: string };

export class DriveClient {
  readonly #token: string;
  constructor(token: string) {
    this.#token = token;
  }

  async #once(path: string, { method = 'GET', query = {}, body, type }: Call): Promise<Response> {
    const headers: Record<string, string> = { Authorization: `Bearer ${this.#token}` };
    if (type) headers['Content-Type'] = type;
    const url = `${HOST}${path}?${new URLSearchParams(query).toString()}`;
    let response: Response;
    try {
      response = await fetch(url, { method, headers, body: body ?? null, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new DriveError('transient');
    }
    if (response.ok) return response;
    throw new DriveError(failureOf(response.status, await response.json().catch(() => null)), response.status);
  }

  /** Every call can be repeated: the ids are chosen before anything is created. */
  async #send(path: string, call: Call = {}): Promise<Response> {
    for (const wait of WAITS_MS) {
      try {
        return await this.#once(path, call);
      } catch (error) {
        if (!(error instanceof DriveError) || error.failure !== 'transient') throw error;
        await sleep(wait);
      }
    }
    return this.#once(path, call);
  }

  async #json<T>(path: string, call?: Call): Promise<T> {
    return (await this.#send(path, call)).json() as Promise<T>;
  }

  /** E-mail of the account that gave the permission. */
  async account(): Promise<string | undefined> {
    const { user } = await this.#json<{ user?: { emailAddress?: string } }>('/drive/v3/about', {
      query: { fields: 'user(emailAddress)' },
    });
    return user?.emailAddress;
  }

  async newId(): Promise<string> {
    const { ids } = await this.#json<{ ids: string[] }>('/drive/v3/files/generateIds', { query: { count: '1', space: 'drive' } });
    if (!ids[0]) throw new DriveError('rejected');
    return ids[0];
  }

  /** Something inside a folder of the trash is in the trash too. */
  async stateOf(id: string): Promise<DriveItemState> {
    try {
      const { trashed } = await this.#json<{ trashed?: boolean }>(`/drive/v3/files/${id}`, { query: { fields: 'trashed' } });
      return trashed ? 'trashed' : 'usable';
    } catch (error) {
      if (error instanceof DriveError && error.status === 404) return 'missing';
      throw error;
    }
  }

  /** False when the id was already used. */
  async createFolder(id: string, name: string, parent?: string): Promise<boolean> {
    try {
      await this.#send('/drive/v3/files', {
        method: 'POST',
        query: { fields: 'id' },
        type: 'application/json; charset=UTF-8',
        body: JSON.stringify({ id, name, mimeType: FOLDER_TYPE, ...(parent && { parents: [parent] }) }),
      });
      return true;
    } catch (error) {
      if (error instanceof DriveError && error.status === 409) return false;
      throw error;
    }
  }

  async upload(file: { folder: string; name: string; mimeType: string; sha256: string; bytes: Uint8Array<ArrayBuffer> }): Promise<DriveFile> {
    const id = await this.newId();
    const metadata = JSON.stringify({ id, name: file.name, parents: [file.folder], appProperties: { sha256: file.sha256 } });
    // The content is binary and may have any text in it; this one is not in a hash.
    const boundary = `castros-${file.sha256}-${id}`;
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
      `--${boundary}\r\nContent-Type: ${file.mimeType}\r\n\r\n`,
      file.bytes,
      `\r\n--${boundary}--`,
    ]);
    try {
      return await this.#json<DriveFile>('/upload/drive/v3/files', {
        method: 'POST',
        query: { uploadType: 'multipart', fields: FIELDS },
        type: `multipart/related; boundary=${boundary}`,
        body,
      });
    } catch (error) {
      // Sent before, and the answer was lost.
      if (error instanceof DriveError && error.status === 409) {
        return this.#json<DriveFile>(`/drive/v3/files/${id}`, { query: { fields: FIELDS } });
      }
      throw error;
    }
  }

  /** The same content, already in the folder (RF-HUB-14). */
  async findCopy(folder: string, sha256: string): Promise<DriveFile | undefined> {
    const { files } = await this.#json<{ files?: DriveFile[] }>('/drive/v3/files', {
      query: {
        q: `'${folder}' in parents and trashed = false and appProperties has { key='sha256' and value='${sha256}' }`,
        fields: `files(${FIELDS})`,
        pageSize: '1',
      },
    });
    return files?.[0];
  }

  /** To the trash, where Google deletes it after 30 days. One that is gone already is fine. */
  async trash(id: string): Promise<void> {
    try {
      await this.#send(`/drive/v3/files/${id}`, {
        method: 'PATCH',
        query: { fields: 'id' },
        type: 'application/json; charset=UTF-8',
        body: '{"trashed":true}',
      });
    } catch (error) {
      if (!(error instanceof DriveError) || error.status !== 404) throw error;
    }
  }

  /** Files of a folder, the latest first. Up to 100. */
  async list(folder: string): Promise<DriveFile[]> {
    const { files } = await this.#json<{ files?: DriveFile[] }>('/drive/v3/files', {
      query: {
        q: `'${folder}' in parents and trashed = false and mimeType != '${FOLDER_TYPE}'`,
        fields: `files(${FIELDS})`,
        orderBy: 'createdTime desc',
        pageSize: '100',
      },
    });
    return files ?? [];
  }

  async download(id: string): Promise<Uint8Array<ArrayBuffer>> {
    const response = await this.#send(`/drive/v3/files/${id}`, { query: { alt: 'media' } });
    try {
      return new Uint8Array(await response.arrayBuffer());
    } catch {
      throw new DriveError('transient');
    }
  }
}
