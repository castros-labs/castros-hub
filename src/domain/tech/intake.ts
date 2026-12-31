// What the intake and the forms of clients, devices and repairs write (RF-TECH-01, 04, 06, 07, 74, 75, 87, 88). The app
// builds the same documents (castros-tech lib/application).
import type {
  DeviceCategory,
  TechClient,
  TechDevice,
  TechReferral,
  TechReferralAnswer,
  TechUnlockCode,
  TechUnlockCodeType,
  TechWorkOrder,
} from '../../contracts/index.ts';
import { addDays } from '../shared/dates.ts';
import { stable } from '../shared/stable.ts';
import { normalizeText } from '../shared/text.ts';
import { refuse } from './refusal.ts';
import { startWarranty, withPrice } from './status.ts';

export const DEFAULT_WARRANTY_DAYS = 90;
export const CODE_NOT_NEEDED = 'Código de desbloqueio não necessário para verificar a anomalia.';

/** Undefined when nothing was written. */
const given = (text: string) => text.trim() || undefined;
const oneLine = (text: string) => given(text)?.replace(/ +/g, ' ');

// ------------------------------------------------------------------ clients

/** Fields of the form. Empty text is "not given". */
export type ClientDraft = { name: string; phoneE164: string | undefined; email: string; notes: string };

export const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ');

function clientFields({ name, phoneE164, email, notes }: ClientDraft) {
  const clean = cleanName(name);
  return { name: clean, nameNormalized: normalizeText(clean), phoneE164, email: given(email)?.toLowerCase(), notes: given(notes) };
}

export const newClient = (draft: ClientDraft, answer: TechReferralAnswer, at: string): TechClient => ({
  ...clientFields(draft),
  referral: { answer, recordedAt: at },
  schemaVersion: 1,
});

export const editClient = (client: TechClient, draft: ClientDraft): TechClient => ({ ...client, ...clientFields(draft) });

const MAX_ANSWERS = 50;

/** `referral` after the client remembered (RF-TECH-88). The same one when nothing changed. */
export function changeReferral(referral: TechReferral, answer: TechReferralAnswer, at: string): TechReferral {
  if (stable(referral.answer) === stable(answer)) return referral;
  return { answer, recordedAt: at, history: [...(referral.history ?? []), { at, from: referral.answer, to: answer }].slice(-MAX_ANSWERS) };
}

// ------------------------------------------------------------------ devices

export type DeviceDraft = { category: DeviceCategory; brand: string; model: string; serialOrImei: string; notes: string };

const deviceFields = ({ category, brand, model, serialOrImei, notes }: DeviceDraft) => ({
  category,
  brand: oneLine(brand),
  model: oneLine(model),
  serialOrImei: oneLine(serialOrImei),
  notes: oneLine(notes),
});

export const newDevice = (clientId: string, draft: DeviceDraft): TechDevice => ({ clientId, ...deviceFields(draft), schemaVersion: 1 });
export const editDevice = (device: TechDevice, draft: DeviceDraft): TechDevice => ({ ...device, ...deviceFields(draft) });

export type CodeDraft = { type: TechUnlockCodeType; value: string };

/** What the owner decided about the code of a device, with the one that was on the screen. */
export type CodeAnswer = { shown: TechUnlockCode | undefined; next: 'keep' | 'remove' | CodeDraft };

const isSameCode = (a: CodeDraft | undefined, b: CodeDraft | undefined) => a?.type === b?.type && a?.value === b?.value;

/** The code after `answer`. Refused when another device changed it since it was shown. `woId`: where it was answered. */
export function codeAfter(stored: TechUnlockCode | undefined, { shown, next }: CodeAnswer, at: string, woId?: string): TechUnlockCode | undefined {
  const wanted = next === 'keep' ? shown : next === 'remove' ? undefined : next;
  // The answer to the last attempt was lost, or somebody wrote the same.
  if (!isSameCode(stored, shown) && !isSameCode(stored, wanted)) refuse('codeChanged');
  return wanted && { type: wanted.type, value: wanted.value, updatedAt: at, updatedInWo: woId };
}

// ------------------------------------------------------------------ repairs

export type RepairDraft = {
  problem: string;
  damage: string;
  receivedOn: string;
  hasWarranty: boolean;
  warrantyDays: number;
  /** Kept in the history: the answer about the code on a possible warranty. */
  note?: string | undefined;
};

type Owner = { clientId: string; client: TechClient; deviceId: string; device: TechDevice };

/** With its final number: the Hub always has a connection. The provisional one is of the contract, and is never seen. */
export function newRepair({ clientId, client, deviceId, device }: Owner, draft: RepairDraft, numbers: { final: number; provisional: string }, at: string): TechWorkOrder {
  const { category, brand, model, serialOrImei } = device;
  return {
    woNumber: `WO-${String(numbers.final).padStart(4, '0')}`,
    provisionalNumber: numbers.provisional,
    numberStatus: 'final',
    clientId,
    deviceId,
    clientSnapshot: { name: client.name, phoneE164: client.phoneE164 },
    deviceSnapshot: { category, brand, model, serialOrImei },
    status: 'received',
    statusHistory: [{ status: 'received', at, note: draft.note }],
    lastStatusChangeAt: at,
    receivedOn: draft.receivedOn,
    reportedProblem: draft.problem.trim(),
    visibleDamage: given(draft.damage),
    repairWarranty: { enabled: draft.hasWarranty, days: draft.warrantyDays },
    warrantyReopenCount: 0,
    partsCostCents: 0,
    partsClientCents: 0,
    shippingCostCents: 0,
    payment: { status: 'unpaid', paidCents: 0, depositCents: 0 },
    photoCount: 0,
    schemaVersion: 1,
  };
}

const NUMBER_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const provisionalNumber = () =>
  `WO-TMP-${Array.from({ length: 4 }, () => NUMBER_CHARS[Math.floor(Math.random() * NUMBER_CHARS.length)]).join('')}`;

/** Its state, its client and its device are not here: the first has its own steps, and the others never change. */
export type RepairEdit = Omit<RepairDraft, 'note'> & {
  diagnosis: string;
  resolution: string;
  /** Only once delivered. */
  finalPriceCents: number | undefined;
};

/** What was done has to be written from "Pronta" on. */
export const needsResolution = ({ status, deliveredOn }: TechWorkOrder) => status === 'ready' || deliveredOn !== undefined;

export function editRepair(order: TechWorkOrder, draft: RepairEdit): TechWorkOrder {
  const { repairWarranty: was } = order;
  let warranty = { ...was, enabled: draft.hasWarranty, days: draft.warrantyDays };
  if (stable(warranty) !== stable(was)) {
    // Counted again from the delivery that started it.
    const start = was.until === undefined ? order.deliveredOn : addDays(was.until, -was.days);
    if (start !== undefined) warranty = startWarranty(warranty, start);
  }
  const after: TechWorkOrder = {
    ...order,
    reportedProblem: draft.problem.trim(),
    visibleDamage: given(draft.damage),
    diagnosis: given(draft.diagnosis),
    resolution: given(draft.resolution),
    receivedOn: draft.receivedOn,
    repairWarranty: warranty,
  };
  const price = draft.finalPriceCents;
  return price === undefined || price === order.finalPriceCents ? after : withPrice(after, price);
}
