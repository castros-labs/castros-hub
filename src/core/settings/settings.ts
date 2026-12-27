// Owner settings shared by every device: system/settings (firestore-schema.md).
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { DashboardLayoutSchema, type DashboardLayout } from '../../contracts/index.ts';
import { getDb } from '../firebase/firestore.ts';
import { trackWrite } from '../firebase/pendingWrites.ts';
import { liveStore } from '../live.ts';
import { clampIdleMinutes, setIdleLockMinutesLocally } from './idleLock.ts';

const settingsRef = () => doc(getDb(), 'system', 'settings');

/** Follows system/settings. Start it only once the owner is signed in. */
export function watchSettings(): () => void {
  return onSnapshot(
    settingsRef(),
    (snap) => setIdleLockMinutesLocally(clampIdleMinutes(snap.get('idleLockMinutes') as unknown)),
    () => undefined,
  );
}

export function saveIdleLockMinutes(minutes: number): void {
  const value = clampIdleMinutes(minutes);
  setIdleLockMinutesLocally(value);
  void trackWrite(setDoc(settingsRef(), { idleLockMinutes: value }, { merge: true }));
}

/** Order of the cards of "Hoje" (RF-HUB-43). Null: the default one. The same document as above, so it is not read twice. */
export const hubLayout = liveStore<DashboardLayout | null>((next, fail) =>
  onSnapshot(settingsRef(), (snap) => next(DashboardLayoutSchema.safeParse(snap.get('dashboards.hub')).data ?? null), fail),
);

/** The ones of the apps, in the same document, stay as they are. */
export function saveHubLayout(layout: DashboardLayout): void {
  void trackWrite(setDoc(settingsRef(), { dashboards: { hub: layout } }, { merge: true }));
}
