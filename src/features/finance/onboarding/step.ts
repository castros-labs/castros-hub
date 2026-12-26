import { SYNC_KEY_PREFIX } from '../../../core/firebase/cachedCollection.ts';

/** Every step writes at once: only where the owner was is kept here, until they sign out. */
const STEP_KEY = `${SYNC_KEY_PREFIX}setupStep`;

export const lastStep = () => Number(localStorage.getItem(STEP_KEY) ?? 0) || 0;
export const rememberStep = (step: number) => localStorage.setItem(STEP_KEY, String(step));
export const forgetStep = () => localStorage.removeItem(STEP_KEY);
