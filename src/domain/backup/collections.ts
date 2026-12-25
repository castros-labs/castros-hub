// What a backup has (docs/06-operations/backups.md). A browser cannot ask Firestore which collections exist, so every
// collection of docs/03-data/firestore-schema.md is named here, also the ones of modules that are still to come.

/** Documents that hold collections, or that are alone in theirs. */
export const DOCUMENTS = [
  'system/settings',
  'finance/main',
  'finance/market',
  'tech/main',
  'testCatalog/draft',
  'testCatalog/published',
  'bridge/main',
  'notifications/main',
  'audit/main',
] as const;

/** Read first and again at the end: any transaction, payment or merge changes one of them. */
export const WATCHED = ['finance/main/accounts', 'finance/main/summaries', 'finance/main/cardStatements', 'finance/main/entities'] as const;

/** `*` stands for each document of the collection before it. */
export const COLLECTIONS = [
  ...WATCHED,
  'finance/main/transactions',
  'finance/main/paymentMethods',
  'finance/main/categories',
  'finance/main/categoryRules',
  'finance/main/thirdParties',
  'finance/main/recurring',
  'finance/main/netWorthSnapshots',
  'finance/main/portfolios',
  'finance/main/instruments',
  'finance/main/trades',
  'finance/main/savingsCertificates',
  'finance/main/savingsCertificates/*/events',
  'finance/main/pprPlans',
  'finance/main/pprPlans/*/events',
  'finance/main/challenges',
  'finance/main/allocation',
  'finance/main/warranties',
  'finance/main/vehicles',
  'finance/main/vehicleDeadlines',
  'finance/market/quotes',
  'tech/main/clients',
  'tech/main/devices',
  'tech/main/workOrders',
  'tech/main/workOrders/*/parts',
  'tech/main/workOrders/*/payments',
  'tech/main/workOrders/*/photos',
  'tech/main/workOrders/*/diagnostics',
  'tech/main/workOrders/*/documents',
  'tech/main/suppliers',
  'tech/main/stockItems',
  'tech/main/stockMovements',
  'tech/main/priceBook',
  'tech/main/priceBook/*/observations',
  'tech/main/overheadExpenses',
  'tech/main/counters',
  'tech/main/testSessions',
  'tech/main/monthlyStats',
  'testCatalog/draft/tests',
  'testCatalog/draft/profiles',
  'testCatalog/published/versions',
  'testCatalog/stats/months',
  'bridge/main/events',
  'notifications/main/schedule',
  'audit/main/entries',
] as const;

/** One document per month, YYYY-MM. The rules only let each one be read by its id, not the collection. */
export const BY_MONTH = { collection: 'testCatalog/stats/months', first: '2026-12' } as const;

/** Left out on purpose: of no use after a restore. */
export const NOT_IN_BACKUP = ['finance/main/writes', 'notifications/main/pushSubscriptions'] as const;

/** The collection of a document, as it is written in COLLECTIONS. The single documents count together, by domain. */
export function collectionOf(path: string): string {
  return path
    .split('/')
    .slice(0, -1)
    .map((segment, index) => (index >= 3 && index % 2 === 1 ? '*' : segment))
    .join('/');
}

const KNOWN: ReadonlySet<string> = new Set([...COLLECTIONS, ...DOCUMENTS.map(collectionOf)]);

export const isKnownCollection = (collection: string): boolean => KNOWN.has(collection);
