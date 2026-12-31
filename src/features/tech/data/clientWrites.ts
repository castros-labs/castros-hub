// What the Hub changes in a client (RF-TECH-01, 88, 89). A new one is in intakeWrites.ts.
import { doc, getDocs, limit, query, where, type Transaction } from 'firebase/firestore/lite';
import { TechClientSchema, type TechClient, type TechReferralAnswer, type TechReferralReward } from '../../../contracts/index.ts';
import { run } from '../../../core/firebase/serverWrites.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { changeReferral, editClient, type ClientDraft } from '../../../domain/tech/intake.ts';
import { refuse } from '../../../domain/tech/refusal.ts';
import { deleteForGood, inTech, put, read, withEdits } from './server.ts';

const clientRef = (id: string) => doc(inTech('clients'), id);
const readClient = async (t: Transaction, id: string): Promise<TechClient> => (await read(t, clientRef(id), TechClientSchema)) ?? refuse('clientGone');

export const saveClient = (id: string, shown: TechClient, draft: ClientDraft): Promise<void> =>
  run(async (t) => {
    const now = await readClient(t, id);
    put(t, clientRef(id), TechClientSchema, now, withEdits(now, shown, editClient(shown, draft)));
  });

/** The one who recommended still has to be there. */
export async function checkReferrer(t: Transaction, id: string, { referredByClientId: referrer }: TechReferralAnswer): Promise<void> {
  if (referrer === id) refuse('recommendsItself');
  if (referrer !== undefined) await readClient(t, referrer);
}

export const saveReferral = (id: string, shown: TechClient, answer: TechReferralAnswer): Promise<void> =>
  run(async (t) => {
    const now = await readClient(t, id);
    // The answer to the last attempt was lost.
    if (stable(now.referral.answer) === stable(answer)) return;
    await checkReferrer(t, id, answer);
    const referral = changeReferral(shown.referral, answer, new Date().toISOString());
    put(t, clientRef(id), TechClientSchema, now, withEdits(now, shown, { ...shown, referral }));
  });

/** One thank-you being added or removed. The same object is used again when the owner repeats it. */
export type RewardChange = { readonly reward: TechReferralReward; readonly isRemoved: boolean; readonly tried: Set<string | undefined> };

export const saveReward = (id: string, { reward, isRemoved, tried }: RewardChange): Promise<void> =>
  run(async (t) => {
    const now = await readClient(t, id);
    const before = now.referralRewards ?? [];
    if (tried.has(stable(before))) return;
    // One only: two can be the same.
    const at = before.findIndex((other) => stable(other) === stable(reward));
    const after = !isRemoved ? [...before, reward] : at < 0 ? before : before.toSpliced(at, 1);
    tried.add(stable(after));
    put(t, clientRef(id), TechClientSchema, now, { ...now, referralRewards: after.length > 0 ? after : undefined });
  });

/** Only one that never had a repair nor recommended anybody. Its devices go with it. */
export const deleteClient = (id: string): Promise<void> =>
  run(async (t) => {
    const ref = clientRef(id);
    // The answer to the last attempt was lost.
    if (!(await t.get(ref)).exists()) return;
    const [orders, brought, devices] = await Promise.all([
      getDocs(query(inTech('workOrders'), where('clientId', '==', id), limit(1))),
      getDocs(query(inTech('clients'), where('referral.answer.referredByClientId', '==', id), limit(1))),
      getDocs(query(inTech('devices'), where('clientId', '==', id))),
    ]);
    if (!orders.empty) refuse('clientHasWorkOrders');
    if (!brought.empty) refuse('clientRecommendedOthers');
    deleteForGood(t, ref, `Cliente sem WO apagado (equipamentos: ${devices.size})`, devices.docs.map((device) => device.ref));
  });
