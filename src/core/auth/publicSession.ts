// Session in the project of the public site (RF-HUB-44). It follows the Hub session: the Google credential of the
// normal sign-in also signs in here. When that fails, only the Site module is affected.
import { onAuthStateChanged, signInWithCredential, signOut, type OAuthCredential, type User } from 'firebase/auth';
import { useSyncExternalStore } from 'react';
import { publicAuth } from '../firebase/publicApp.ts';

export type PublicSession = 'connecting' | 'disconnected' | 'noClaim' | 'ready';

let state: PublicSession = 'connecting';
const listeners = new Set<() => void>();

function set(next: PublicSession): void {
  state = next;
  for (const listener of listeners) listener();
}

export function usePublicSession(): PublicSession {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

/** Same test as isOwner() in firebase/public/firestore.rules. */
async function check(user: User | null): Promise<void> {
  if (!user) return set('disconnected');
  // From the server, so that a claim set a moment ago counts; offline, the last token.
  const token = await user.getIdTokenResult(true).catch(() => user.getIdTokenResult().catch(() => null));
  // Signed out, or replaced, while waiting.
  if (publicAuth?.currentUser !== user) return;
  if (!token) return set('disconnected');
  set(token.claims.owner === true && token.signInProvider === 'google.com' ? 'ready' : 'noClaim');
}

export function startPublicSession(): void {
  if (publicAuth) onAuthStateChanged(publicAuth, (user) => void check(user));
}

/** Signs in with the credential of a Google sign-in just made in the Hub. Never throws: the Hub works without it. */
export async function connectPublic(credential: OAuthCredential | null): Promise<void> {
  if (!publicAuth || !credential) return;
  set('connecting');
  try {
    const { user } = await signInWithCredential(publicAuth, credential);
    await check(user);
  } catch (error) {
    // The code only: no e-mail or token in the console.
    console.warn('Public project sign-in failed:', (error as { code?: string }).code ?? 'unknown');
    set('disconnected');
  }
}

export async function disconnectPublic(): Promise<void> {
  if (publicAuth) await signOut(publicAuth).catch(() => undefined);
}
