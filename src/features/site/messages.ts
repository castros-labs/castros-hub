// Messages from the contact page of the public site (RF-HUB-55). Untrusted text: validated, and shown only as text.
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getCountFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type QuerySnapshot,
} from 'firebase/firestore';
import { SiteMessageSchema, type SiteMessage, type SiteMessageStatus } from '../../contracts/index.ts';
import { trackWrite } from '../../core/firebase/pendingWrites.ts';
import { getPublicDb } from '../../core/firebase/publicFirestore.ts';

/** The privacy page of the site promises 90 days. */
export const KEEP_DAYS = 90;
const KEEP_LIMIT_DAYS = 7;
const DAY_MS = 86_400_000;

/** `message` is undefined when the document does not follow the contract: it can only be deleted. */
export type Entry = { id: string; message: SiteMessage | undefined };

const messages = () => collection(getPublicDb(), 'messages');
const settings = () => doc(getPublicDb(), 'site', 'settings');

function read(snap: QuerySnapshot): Entry[] {
  return snap.docs.map((d) => {
    const data = d.data();
    const createdAt: unknown = data.createdAt;
    const parsed = SiteMessageSchema.safeParse({
      ...data,
      createdAt: createdAt instanceof Timestamp ? createdAt.toDate().toISOString() : createdAt,
    });
    return { id: d.id, message: parsed.data };
  });
}

/** Newest first, at most `max`. */
export function watchMessages(max: number, onNext: (entries: Entry[]) => void, onError: () => void): () => void {
  return onSnapshot(query(messages(), orderBy('createdAt', 'desc'), limit(max)), (snap) => onNext(read(snap)), onError);
}

/** How many wait for an answer. Only the number leaves the server, so it needs a connection. One read. */
export async function countWaiting(): Promise<number> {
  return (await getCountFromServer(query(messages(), where('status', '==', 'received')))).data().count;
}

/** The switch the rules read (site/settings.messagesOpen). Missing means closed. */
export function watchMessagesOpen(onNext: (open: boolean) => void, onError: () => void): () => void {
  return onSnapshot(settings(), (snap) => onNext(snap.get('messagesOpen') === true), onError);
}

export function setMessagesOpen(open: boolean): Promise<void> {
  return trackWrite(setDoc(settings(), { messagesOpen: open }, { merge: true }));
}

export function setStatus(id: string, status: SiteMessageStatus): Promise<void> {
  return trackWrite(updateDoc(doc(messages(), id), { status }));
}

export function deleteMessage(id: string): Promise<void> {
  return trackWrite(deleteDoc(doc(messages(), id)));
}

async function deleteAll(refs: DocumentReference[]): Promise<void> {
  if (refs.length === 0) return;
  const batch = writeBatch(getPublicDb());
  for (const ref of refs) batch.delete(ref);
  await trackWrite(batch.commit());
}

/** Deletes messages older than 90 days and day counters older than 7. At most 400 of each per visit. */
export async function cleanUp(now = Date.now()): Promise<void> {
  const oldMessages = query(messages(), where('createdAt', '<', Timestamp.fromMillis(now - KEEP_DAYS * DAY_MS)), limit(400));
  // Document ids are UTC days, as in the rules.
  const day = new Date(now - KEEP_LIMIT_DAYS * DAY_MS).toISOString().slice(0, 10);
  const oldLimits = query(collection(getPublicDb(), 'messageLimits'), where(documentId(), '<', day), limit(400));
  for (const old of [oldMessages, oldLimits]) await deleteAll((await getDocs(old)).docs.map((d) => d.ref));
}

/** Where to answer. The address is encoded: a visitor could write "a@b.pt?bcc=…". */
export function answerLinks(message: SiteMessage): { label: string; href: string }[] {
  if (message.email) {
    const address = message.email.split('@').map(encodeURIComponent).join('@');
    const subject = message.lang === 'en' ? 'Your message to castro’s' : 'A sua mensagem ao castro’s';
    return [{ label: 'E-mail', href: `mailto:${address}?subject=${encodeURIComponent(subject)}` }];
  }
  if (!message.phoneE164) return [];
  return [
    { label: 'WhatsApp', href: `https://wa.me/${message.phoneE164.slice(1)}` },
    { label: 'Ligar', href: `tel:${message.phoneE164}` },
  ];
}
