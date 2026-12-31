// What the Hub changes in a device and in its unlock code (RF-TECH-04, 74…78). A new one is in intakeWrites.ts.
import { doc, getDocs, limit, query, where, type Transaction } from 'firebase/firestore/lite';
import { TechDeviceSchema, type TechDevice } from '../../../contracts/index.ts';
import { run } from '../../../core/firebase/serverWrites.ts';
import { codeAfter, editDevice, type CodeAnswer, type DeviceDraft } from '../../../domain/tech/intake.ts';
import { refuse } from '../../../domain/tech/refusal.ts';
import { deleteForGood, inTech, put, read, withEdits } from './server.ts';

const deviceRef = (id: string) => doc(inTech('devices'), id);
const readDevice = async (t: Transaction, id: string): Promise<TechDevice> => (await read(t, deviceRef(id), TechDeviceSchema)) ?? refuse('deviceGone');

export const saveDevice = (id: string, shown: TechDevice, draft: DeviceDraft): Promise<void> =>
  run(async (t) => {
    const now = await readDevice(t, id);
    put(t, deviceRef(id), TechDeviceSchema, now, withEdits(now, shown, editDevice(shown, draft)));
  });

/** Reads and writes: only once everything else was read. */
export async function answerCode(t: Transaction, id: string, answer: CodeAnswer, at: string, woId?: string): Promise<void> {
  const now = await readDevice(t, id);
  put(t, deviceRef(id), TechDeviceSchema, now, { ...now, unlockCode: codeAfter(now.unlockCode, answer, at, woId) });
}

/** `woId`: the repair where it is being changed. */
export const saveCode = (id: string, answer: CodeAnswer, woId?: string): Promise<void> =>
  run((t) => answerCode(t, id, answer, new Date().toISOString(), woId));

/** Only one that never had a repair. */
export const deleteDevice = (id: string): Promise<void> =>
  run(async (t) => {
    const ref = deviceRef(id);
    // The answer to the last attempt was lost.
    if (!(await t.get(ref)).exists()) return;
    const orders = await getDocs(query(inTech('workOrders'), where('deviceId', '==', id), limit(1)));
    if (!orders.empty) refuse('deviceHasWorkOrders');
    deleteForGood(t, ref, 'Equipamento sem WO apagado');
  });
