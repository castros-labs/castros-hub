// "Nova reparação" (RF-TECH-06, 07, 74, 75): the client, the device, its code and the repair, with its final number, are
// one transaction on the server (docs/04-flows/seq-wo-numbering.md). The app writes the same, but numbers it afterwards.
import { doc, getDoc } from 'firebase/firestore/lite';
import {
  TechClientSchema,
  TechCounterSchema,
  TechDeviceSchema,
  TechWorkOrderSchema,
  type TechReferralAnswer,
} from '../../../contracts/index.ts';
import { created, run, stamp } from '../../../core/firebase/serverWrites.ts';
import { stable } from '../../../domain/shared/stable.ts';
import {
  codeAfter,
  newClient,
  newDevice,
  newRepair,
  provisionalNumber,
  type ClientDraft,
  type CodeAnswer,
  type DeviceDraft,
  type RepairDraft,
} from '../../../domain/tech/intake.ts';
import { refuse } from '../../../domain/tech/refusal.ts';
import { numberOf } from '../../../domain/tech/workOrders.ts';
import { checkReferrer } from './clientWrites.ts';
import { inTech, put, read, readable, stored } from './server.ts';

const counterRef = () => doc(inTech('counters'), 'workOrders');

/** False until the first repair has its number: until then the first one can be chosen, in the app. */
export const isNumbering = async (): Promise<boolean> => (await getDoc(counterRef())).exists();

/** One intake. The same object is used again when the owner repeats it: the ids are already chosen. */
export type Intake = {
  readonly orderId: string;
  readonly clientId: string;
  readonly deviceId: string;
  readonly tried: Set<string | undefined>;
};

export const newIntake = (): Intake => {
  const id = (name: string) => doc(inTech(name)).id;
  return { orderId: id('workOrders'), clientId: id('clients'), deviceId: id('devices'), tried: new Set() };
};

export type IntakeDraft = {
  client: { id: string } | { draft: ClientDraft; answer: TechReferralAnswer };
  device: { id: string } | { draft: DeviceDraft };
  /** Undefined: nothing to write about it. */
  code: CodeAnswer | undefined;
  repair: RepairDraft;
};

/** `isUnsure`: an earlier attempt had already created it, and the form was changed since. */
type Created = { number: string; isUnsure: boolean };

/** Several devices can be asking for a number at the same time. */
const TRIES = 6;

export function createRepair({ orderId, clientId: newClientId, deviceId: newDeviceId, tried }: Intake, draft: IntakeDraft): Promise<Created> {
  tried.add(stable(draft));
  return run(async (t) => {
    const ref = doc(inTech('workOrders'), orderId);
    const written = await read(t, ref, TechWorkOrderSchema);
    // The answer to the last attempt was lost.
    if (written) return { number: numberOf(written), isUnsure: tried.size > 1 };

    const at = new Date().toISOString();
    const counter = await read(t, counterRef(), TechCounterSchema);
    const isNewClient = 'draft' in draft.client;
    const clientId = 'id' in draft.client ? draft.client.id : newClientId;
    const clientRef = doc(inTech('clients'), clientId);
    if ('answer' in draft.client) await checkReferrer(t, clientId, draft.client.answer);
    const client =
      'id' in draft.client
        ? ((await read(t, clientRef, TechClientSchema)) ?? refuse('clientGone'))
        : newClient(draft.client.draft, draft.client.answer, at);
    const deviceId = 'id' in draft.device ? draft.device.id : newDeviceId;
    const deviceRef = doc(inTech('devices'), deviceId);
    const before = 'id' in draft.device ? ((await read(t, deviceRef, TechDeviceSchema)) ?? refuse('deviceGone')) : undefined;
    let device = 'draft' in draft.device ? newDevice(clientId, draft.device.draft) : (before ?? refuse('deviceGone'));
    if (device.clientId !== clientId) refuse('deviceGone');
    if (draft.code) device = { ...device, unlockCode: codeAfter(device.unlockCode, draft.code, at, orderId) };

    const next = counter?.next ?? 1;
    const order = newRepair({ clientId, client, deviceId, device }, draft.repair, { final: next, provisional: provisionalNumber() }, at);
    if (counter) t.update(counterRef(), { next: next + 1, ...stamp() });
    else t.set(counterRef(), { next: next + 1, schemaVersion: 1, ...created() });
    if (isNewClient) t.set(clientRef, { ...stored(readable(TechClientSchema, client, 'clients')), ...created() });
    if (before) put(t, deviceRef, TechDeviceSchema, before, device);
    else t.set(deviceRef, { ...stored(readable(TechDeviceSchema, device, 'devices')), ...created() });
    t.set(ref, { ...stored(readable(TechWorkOrderSchema, order, 'workOrders')), ...created() });
    return { number: numberOf(order), isUnsure: false };
  }, TRIES);
}
