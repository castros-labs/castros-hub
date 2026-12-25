// Hub session (docs/04-flows/seq-auth-session.md):
// Google sign-in gated by the owner claim (RF-HUB-01), idle lock (RF-HUB-03),
// sign-out with cache wipe (RF-HUB-04) and revocation handling (RF-HUB-05).
import { FirebaseError } from 'firebase/app';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { useSyncExternalStore } from 'react';
import { auth } from '../firebase/app.ts';
import { followWipes, wipeLocalData } from '../firebase/wipe.ts';
import { getIdleLockMinutes } from '../settings/idleLock.ts';
import { clearActivity, isIdle, touchActivity } from './idle.ts';
import { connectPublic, disconnectPublic, startPublicSession } from './publicSession.ts';

export type Session =
  | { status: 'loading' }
  | { status: 'signedOut'; message?: string }
  | { status: 'checking' }
  | { status: 'noAccess'; email: string | null }
  | { status: 'active'; user: User }
  | { status: 'locked'; user: User; message?: string }
  | { status: 'signingOut' };

const LOCKED_KEY = 'castros.locked';
const HAD_SESSION_KEY = 'castros.hadSession';
/** Written by src/app/modules.ts. */
export const LAST_ROUTES_KEY = 'castros.lastRoutes';
const NOTICE_KEY = 'castros.signedOutNotice';
const TOKEN_CHECK_EVERY_MS = 5 * 60_000;

let session: Session = { status: 'loading' };
const listeners = new Set<() => void>();

function set(next: Session): void {
  session = next;
  for (const listener of listeners) listener();
}

export function getSession(): Session {
  return session;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSession(): Session {
  return useSyncExternalStore(subscribeSession, getSession);
}

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

export const idleLimitMs = () => getIdleLockMinutes() * 60_000;

/** Owner = custom claim owner == true, signed in with Google (same test as the Firestore rules). */
async function isOwner(user: User, forceRefresh = false): Promise<boolean> {
  const token = await user.getIdTokenResult(forceRefresh);
  return token.claims.owner === true && token.signInProvider === 'google.com';
}

async function refuse(user: User): Promise<void> {
  set({ status: 'noAccess', email: user.email });
  await signOut(auth);
}

let signingOut = false;
let lastTokenCheck = 0;

/**
 * Refreshes the ID token from the server. A revoked session fails with auth/user-token-expired:
 * the SDK then signs out, and onUser(null) wipes the cache. Offline errors are ignored.
 */
function checkToken(user: User): void {
  lastTokenCheck = Date.now();
  isOwner(user, true)
    .then((owner) => (owner ? undefined : refuse(user)))
    .catch(() => undefined);
}

async function onUser(user: User | null): Promise<void> {
  if (!user) {
    if (signingOut || session.status === 'noAccess') return;
    if (localStorage.getItem(HAD_SESSION_KEY)) {
      // Signed out without "Terminar sessão": revoked or expired session (RF-HUB-05).
      sessionStorage.setItem(NOTICE_KEY, 'A sessão terminou. Entre novamente.');
      return endSession();
    }
    const message = sessionStorage.getItem(NOTICE_KEY) ?? undefined;
    sessionStorage.removeItem(NOTICE_KEY);
    set({ status: 'signedOut', message });
    return;
  }
  set({ status: 'checking' });
  const owner = await isOwner(user).catch(() => false);
  if (!owner) return refuse(user);
  localStorage.setItem(HAD_SESSION_KEY, '1');
  const locked = localStorage.getItem(LOCKED_KEY) === '1' || isIdle(idleLimitMs());
  if (locked) localStorage.setItem(LOCKED_KEY, '1');
  set(locked ? { status: 'locked', user } : { status: 'active', user });
  checkToken(user);
}

/** Wipes the local cache and reloads; the next load shows the sign-in screen. */
async function endSession(beforeClear?: () => Promise<void>): Promise<void> {
  signingOut = true;
  set({ status: 'signingOut' });
  try {
    await disconnectPublic();
    await wipeLocalData(beforeClear);
  } finally {
    localStorage.removeItem(LOCKED_KEY);
    localStorage.removeItem(HAD_SESSION_KEY);
    // The last page of each module can carry ids of accounts and transactions.
    localStorage.removeItem(LAST_ROUTES_KEY);
    clearActivity();
    location.reload();
  }
}

function onStorage(event: StorageEvent): void {
  if (event.key !== LOCKED_KEY) return;
  // Another tab locked or unlocked.
  if (event.newValue === '1' && session.status === 'active') set({ status: 'locked', user: session.user });
  if (event.newValue !== '1' && session.status === 'locked') set({ status: 'active', user: session.user });
}

function onVisible(): void {
  if (document.visibilityState !== 'visible' || session.status !== 'active') return;
  if (Date.now() - lastTokenCheck >= TOKEN_CHECK_EVERY_MS) checkToken(session.user);
}

let started = false;

/** Starts following Firebase Auth. Call once, before rendering. */
export function startSession(): void {
  if (started) return;
  started = true;
  followWipes();
  window.addEventListener('storage', onStorage);
  document.addEventListener('visibilitychange', onVisible);
  startPublicSession();
  onAuthStateChanged(auth, (user) => void onUser(user));
}

export function messageFor(error: unknown): string | undefined {
  const code = error instanceof FirebaseError ? error.code : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return undefined;
  if (code === 'auth/popup-blocked') return 'O browser bloqueou a janela do Google. Permita pop-ups para este site.';
  if (code === 'auth/network-request-failed') return 'Sem ligação. Tente de novo quando estiver online.';
  if (code === 'auth/user-mismatch') return 'Use a mesma conta Google com que entrou.';
  return 'Não foi possível concluir. Tente de novo.';
}

export async function signInWithGoogle(): Promise<void> {
  // A fresh sign-in starts unlocked, whatever an older session left behind.
  localStorage.removeItem(LOCKED_KEY);
  touchActivity();
  try {
    const result = await signInWithPopup(auth, provider);
    // Only the owner: another account must not leave a user in the public project.
    if (await isOwner(result.user).catch(() => false)) await connectPublic(GoogleAuthProvider.credentialFromResult(result));
  } catch (error) {
    set({ status: 'signedOut', message: messageFor(error) });
  }
}

/** Back to the sign-in screen after "Sem acesso". */
export function dismissNoAccess(): void {
  set({ status: 'signedOut' });
}

/** Hides the content; the cache and the pending writes stay (RF-HUB-03). */
export function lock(): void {
  if (session.status !== 'active') return;
  localStorage.setItem(LOCKED_KEY, '1');
  set({ status: 'locked', user: session.user });
}

export async function unlock(): Promise<void> {
  if (session.status !== 'locked') return;
  const { user } = session;
  try {
    await reauthenticateWithPopup(user, provider);
  } catch (error) {
    if (session.status === 'locked') set({ status: 'locked', user, message: messageFor(error) });
    return;
  }
  localStorage.removeItem(LOCKED_KEY);
  touchActivity();
  set({ status: 'active', user });
}

/** "Ligar ao site": the Hub session goes on, but the public project needs a fresh Google credential (RF-HUB-44). */
export async function connectSite(): Promise<string | undefined> {
  if (session.status !== 'active') return undefined;
  try {
    const result = await reauthenticateWithPopup(session.user, provider);
    await connectPublic(GoogleAuthProvider.credentialFromResult(result));
    return undefined;
  } catch (error) {
    return messageFor(error);
  }
}

/** "Terminar sessão": sign out and remove the cached documents of this browser (RF-HUB-04). */
export function signOutOwner(): Promise<void> {
  return endSession(() => signOut(auth));
}
