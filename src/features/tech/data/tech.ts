// What the Tech module reads. What it writes is in orderWrites.ts, and in the other files that end the same.
// Whole collections come from the local copy, and only their changes are read from the server (RF-HUB-42). Parts,
// photos and documents are read when the page of their work order opens, and so is the history of a price.
import { collection, doc, onSnapshot } from 'firebase/firestore';
import type { z } from 'zod';
import {
  BridgeEventSchema,
  TechClaimSchema,
  TechClientSchema,
  TechDeviceSchema,
  TechDocumentSchema,
  TechOverheadExpenseSchema,
  TechPartSchema,
  TechPhotoSchema,
  TechPriceBookEntrySchema,
  TechPriceObservationSchema,
  TechSettingsSchema,
  TechStockItemSchema,
  TechSupplierSchema,
  TechWorkOrderSchema,
  type BridgeEvent,
  type TechSettings,
} from '../../../contracts/index.ts';
import { watchCached } from '../../../core/firebase/cachedCollection.ts';
import { docsOf, parse, type Doc, type Docs } from '../../../core/firebase/documents.ts';
import { getDb } from '../../../core/firebase/firestore.ts';
import { liveStore, liveStores, type LiveStore } from '../../../core/live.ts';
import { normalizeText } from '../../../domain/shared/text.ts';
import { newestFirst } from '../../../domain/tech/workOrders.ts';

const main = () => doc(getDb(), 'tech', 'main');

type Options<T> = Parameters<typeof docsOf<T>>[2];

function whole<T>(name: string, schema: z.ZodType<T>, options?: Options<T>): LiveStore<Docs<T>> {
  return liveStore(
    (next, fail) => watchCached(collection(main(), name), main(), (snap) => next(docsOf(snap.docs, schema, options)), fail),
    Infinity,
  );
}

const byId = (a: Doc<unknown>, b: Doc<unknown>) => (a.id < b.id ? -1 : 1);

export const workOrders = whole('workOrders', TechWorkOrderSchema, { compare: newestFirst });
export const clients = whole('clients', TechClientSchema, { compare: (a, b) => a.value.name.localeCompare(b.value.name, 'pt') || byId(a, b) });
export const devices = whole('devices', TechDeviceSchema, { compare: byId });
export const expenses = whole('overheadExpenses', TechOverheadExpenseSchema, { compare: byId, keep: (e) => !e.deletedAt });
export const stockItems = whole('stockItems', TechStockItemSchema, { compare: byId });
export const priceBook = whole('priceBook', TechPriceBookEntrySchema, {
  compare: (a, b) => a.value.model.localeCompare(b.value.model, 'pt') || a.value.description.localeCompare(b.value.description, 'pt') || byId(a, b),
});
/** Also the archived ones. */
export const suppliers = whole('suppliers', TechSupplierSchema, { compare: (a, b) => a.value.name.localeCompare(b.value.name, 'pt') || byId(a, b) });
export const claims = whole('claims', TechClaimSchema, { compare: byId, keep: (claim) => !claim.deletedAt });

/** Null when there are none, or they cannot be read. */
export const settings = liveStore<TechSettings | null>((next, fail) =>
  onSnapshot(
    main(),
    (snap) => {
      const data = snap.data();
      // It can exist only with the mark of the last deletion.
      next(data?.schemaVersion === undefined ? null : (parse(TechSettingsSchema, data, 'main') ?? null));
    },
    fail,
  ),
);

/** One event for castros-finance. Null when it is not there, or cannot be read. */
export const bridgeEvent = liveStores((id) =>
  liveStore<BridgeEvent | null>((next, fail) =>
    onSnapshot(
      doc(getDb(), 'bridge', 'main', 'events', id),
      (snap) => {
        const data = snap.data();
        next((data && parse(BridgeEventSchema, data, 'events')) ?? null);
      },
      fail,
    ),
  ),
);

/** Time for the server to confirm that there is nothing. */
const OFFLINE_MS = 3000;

/** What is inside one document of a collection. */
function inside<T>(parent: string, name: string, schema: z.ZodType<T>, options?: Options<T>) {
  return liveStores((id) =>
    liveStore<Docs<T>>((next, fail) => {
      let unknown: ReturnType<typeof setTimeout> | undefined;
      const stop = onSnapshot(
        collection(main(), parent, id, name),
        { includeMetadataChanges: true },
        (snap) => {
          clearTimeout(unknown);
          // Offline, nothing in the local copy may only mean that this page was never opened here.
          if (snap.empty && snap.metadata.fromCache) unknown = setTimeout(fail, OFFLINE_MS);
          else next(docsOf(snap.docs, schema, options));
        },
        fail,
      );
      return () => {
        clearTimeout(unknown);
        stop();
      };
    }),
  );
}

/** Also the ones that left the work order: the costs decide which count. In the order of the app: the first one bought takes the shipping. */
export const parts = inside('workOrders', 'parts', TechPartSchema, {
  compare: (a, b) => normalizeText(a.value.description).localeCompare(normalizeText(b.value.description), 'pt') || byId(a, b),
});
export const photos = inside('workOrders', 'photos', TechPhotoSchema, { compare: (a, b) => a.value.takenAt.localeCompare(b.value.takenAt) });
/** The newest version first. */
export const documents = inside('workOrders', 'documents', TechDocumentSchema, { compare: (a, b) => b.value.version - a.value.version });
/** The oldest first. */
export const observations = inside('priceBook', 'observations', TechPriceObservationSchema, {
  compare: (a, b) => a.value.observedOn.localeCompare(b.value.observedOn) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || byId(a, b),
});
