// What the Tech module reads. What it writes is in orderWrites.ts, and in the other files that end the same.
// Whole collections come from the local copy, and only their changes are read from the server (RF-HUB-42). Parts,
// photos and documents are read when the page of their work order opens.
import { collection, doc, onSnapshot } from 'firebase/firestore';
import type { z } from 'zod';
import {
  TechClaimSchema,
  TechClientSchema,
  TechDeviceSchema,
  TechDocumentSchema,
  TechOverheadExpenseSchema,
  TechPartSchema,
  TechPhotoSchema,
  TechPriceBookEntrySchema,
  TechSettingsSchema,
  TechStockItemSchema,
  TechWorkOrderSchema,
  type TechSettings,
} from '../../../contracts/index.ts';
import { watchCached } from '../../../core/firebase/cachedCollection.ts';
import { docsOf, parse, type Doc, type Docs } from '../../../core/firebase/documents.ts';
import { getDb } from '../../../core/firebase/firestore.ts';
import { liveStore, liveStores, type LiveStore } from '../../../core/live.ts';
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
  compare: (a, b) => a.value.description.localeCompare(b.value.description, 'pt') || byId(a, b),
});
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

/** Time for the server to confirm that there is nothing. */
const OFFLINE_MS = 3000;

function ofWorkOrder<T>(name: string, schema: z.ZodType<T>, options?: Options<T>) {
  return liveStores((woId) =>
    liveStore<Docs<T>>((next, fail) => {
      let unknown: ReturnType<typeof setTimeout> | undefined;
      const stop = onSnapshot(
        collection(main(), 'workOrders', woId, name),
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

/** Also the ones that left the work order: the costs decide which count. */
export const parts = ofWorkOrder('parts', TechPartSchema, { compare: byId });
export const photos = ofWorkOrder('photos', TechPhotoSchema, { compare: (a, b) => a.value.takenAt.localeCompare(b.value.takenAt) });
/** The newest version first. */
export const documents = ofWorkOrder('documents', TechDocumentSchema, { compare: (a, b) => b.value.version - a.value.version });
