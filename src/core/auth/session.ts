// Hub session (docs/04-flows/seq-auth-session.md): Google sign-in gated by the owner claim (RF-HUB-01).
import { FirebaseError } from 'firebase/app';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { useSyncExternalStore } from 'react';
import { auth } from '../firebase/app.ts';

export type Session =
  | { status: 'loading' }
  | { status: 'signedOut'; message?: string }
  | { status: 'checking' }
  | { status: 'noAccess'; email: string | null }
  | { status: 'active'; user: User };

let session: Session = { status: 'loading' };
const listeners = new Set<() => void>();

function set(next: Session): void {
  session = next;
  for (const listener of listeners) listener();
}

export function getSession(): Session {
  return session;
}

export function useSession(): Session {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSession,
  );
}

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

/** Owner = custom claim owner == true, signed in with Google (same test as the Firestore rules). */
async function isOwner(user: User, forceRefresh = false): Promise<boolean> {
  const token = await user.getIdTokenResult(forceRefresh);
  return token.claims.owner === true && token.signInProvider === 'google.com';
}

async function refuse(user: User): Promise<void> {
  set({ status: 'noAccess', email: user.email });
  await signOut(auth);
}

async function onUser(user: User | null): Promise<void> {
  if (!user) {
    if (session.status !== 'noAccess') set({ status: 'signedOut' });
    return;
  }
  set({ status: 'checking' });
  const owner = await isOwner(user).catch(() => false);
  if (!owner) return refuse(user);
  set({ status: 'active', user });
}

let started = false;

/** Starts following Firebase Auth. Call once, before rendering. */
export function startSession(): void {
  if (started) return;
  started = true;
  onAuthStateChanged(auth, (user) => void onUser(user));
}

export function messageFor(error: unknown): string | undefined {
  const code = error instanceof FirebaseError ? error.code : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return undefined;
  if (code === 'auth/popup-blocked') return 'O browser bloqueou a janela do Google. Permita pop-ups para este site.';
  if (code === 'auth/network-request-failed') return 'Sem ligação. Tente de novo quando estiver online.';
  return 'Não foi possível entrar. Tente de novo.';
}

export async function signInWithGoogle(): Promise<void> {
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    set({ status: 'signedOut', message: messageFor(error) });
  }
}

/** Back to the sign-in screen after "Sem acesso". */
export function dismissNoAccess(): void {
  set({ status: 'signedOut' });
}
