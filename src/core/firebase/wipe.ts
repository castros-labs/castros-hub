// Cache wipe across tabs (RF-HUB-04, RF-HUB-05). Firestore is imported on demand.
const CHANNEL = 'castros-session';

/** Clears the Firestore cache of this browser; other tabs are told to let go of it first. */
export async function wipeLocalData(between?: () => Promise<void>): Promise<void> {
  new BroadcastChannel(CHANNEL).postMessage('wipe');
  const { clearLocalData } = await import('./firestore.ts');
  await clearLocalData(between);
}

/** In every tab: when another tab wipes, release the database and reload. */
export function followWipes(): void {
  new BroadcastChannel(CHANNEL).onmessage = (event: MessageEvent) => {
    if (event.data !== 'wipe') return;
    void import('./firestore.ts')
      .then((m) => m.releaseDb())
      .finally(() => setTimeout(() => location.reload(), 1_000));
  };
}
