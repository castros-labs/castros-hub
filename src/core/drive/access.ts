// The owner's permission to keep files in their Google Drive (RF-HUB-11), with Google Identity Services. It is asked
// for apart from the sign-in, when it is first needed. The token lasts one hour and is only kept in memory.
import { auth, usingEmulators } from '../firebase/app.ts';
import { DriveClient, DriveError, EMULATED_DRIVE } from './client.ts';

/** Only the files the apps created: not a sensitive scope. */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SCRIPT = 'https://accounts.google.com/gsi/client';
/** A token about to end is not used. */
const MARGIN_MS = 5 * 60_000;

const clientId = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID;

/** False while this environment has no OAuth client. */
export const isDriveConfigured = usingEmulators || Boolean(clientId);

export type AccessProblem =
  /** The window of Google was closed, or the owner said no. */
  | 'denied'
  /** The browser did not let the window open. */
  | 'blocked'
  /** Google could not be reached. */
  | 'unavailable'
  /** The files would go to the Drive of someone else. */
  | 'otherAccount';

export class DriveAccessError extends Error {
  readonly problem: AccessProblem;
  constructor(problem: AccessProblem) {
    super(problem);
    this.problem = problem;
  }
}

type TokenResponse = { access_token?: string; expires_in?: string | number; error?: string; scope?: string };
type Gis = {
  initTokenClient: (options: {
    client_id: string;
    scope: string;
    login_hint?: string;
    include_granted_scopes: boolean;
    callback: (response: TokenResponse) => void;
    error_callback: (error: { type: string }) => void;
  }) => { requestAccessToken: (options: { prompt: string }) => void };
};
const gis = () => (window as { google?: { accounts?: { oauth2?: Gis } } }).google?.accounts?.oauth2;

let loading: Promise<void> | undefined;

/**
 * Brings Google's script. Call it before the button that needs it is touched: browsers only open a window right after
 * a gesture.
 */
export function prepareDrive(): Promise<void> {
  if (usingEmulators || !isDriveConfigured || gis()) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      loading = undefined;
      reject(new DriveAccessError('unavailable'));
    };
    document.head.append(script);
  });
  return loading;
}

type Token = { value: string; expiresAt: number };
let token: Token | undefined;

async function emulatedToken(): Promise<Token> {
  const response = await fetch(`${EMULATED_DRIVE}/_auth`, { method: 'POST' }).catch(() => undefined);
  if (!response) throw new DriveAccessError('unavailable');
  if (!response.ok) throw new DriveAccessError('denied');
  const { token: value } = (await response.json()) as { token: string };
  return { value, expiresAt: Date.now() + 3_600_000 };
}

function askGoogle(): Promise<Token> {
  return new Promise((resolve, reject) => {
    const oauth2 = gis();
    if (!oauth2 || !clientId) return reject(new DriveAccessError('unavailable'));
    const email = auth.currentUser?.email;
    oauth2
      .initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        include_granted_scopes: false,
        ...(email && { login_hint: email }),
        callback: ({ access_token: value, expires_in: seconds, error, scope }) => {
          if (error || !value || !scope?.split(' ').includes(SCOPE)) return reject(new DriveAccessError('denied'));
          resolve({ value, expiresAt: Date.now() + Number(seconds) * 1000 });
        },
        error_callback: ({ type }) => reject(new DriveAccessError(type === 'popup_failed_to_open' ? 'blocked' : 'denied')),
      })
      // Empty: Google only asks the first time.
      .requestAccessToken({ prompt: '' });
  });
}

/** The Drive of the owner. It can open Google's window, so call it straight from a click. */
export async function openDrive(): Promise<DriveClient> {
  if (token && token.expiresAt - MARGIN_MS > Date.now()) return new DriveClient(token.value);
  token = undefined;
  if (!usingEmulators && !gis()) await prepareDrive();
  const fresh = await (usingEmulators ? emulatedToken() : askGoogle());
  const drive = new DriveClient(fresh.value);
  // Another account has other folders, and the ids stored in system/settings would be lost.
  const account = await drive.account();
  if (account?.toLowerCase() !== auth.currentUser?.email?.toLowerCase()) throw new DriveAccessError('otherAccount');
  token = fresh;
  return drive;
}

/** After Google refuses the token, the next click asks for another. */
export function forgetToken(error: unknown): void {
  if (error instanceof DriveError && error.failure === 'unauthorized') token = undefined;
}
