# Firestore schema

> Physical data layout of the production database. The same structure is used in `castros-labs-dev`. Rules: [security-rules.md](security-rules.md) · Indexes: [indexes.md](indexes.md) · Implementation: [`firebase/`](../../firebase/).

## Conventions

| Topic | Rule |
|---|---|
| Naming | English `camelCase` for collections and fields; IDs are Firestore auto-IDs unless stated |
| Root layout | Each domain has a **root collection** with an **anchor document** (`main`) that holds the domain settings; data lives in subcollections. Rules can therefore protect whole domains with one match |
| Money | `*Cents`: `int`, euros × 100. No floats |
| Fractions | `*Micros`: `int`, × 10⁶ (ETF quantities, unit prices, weekly factor) |
| Calendar dates | `string` `YYYY-MM-DD` (`*Date`, `*On`) |
| Months | `string` `YYYY-MM` (`accountingMonth`, summary IDs) |
| Instants | `timestamp` (`*At`), written with `serverTimestamp()` when possible |
| Common fields | Every mutable document has `createdAt`, `updatedAt` (`timestamp`) and `schemaVersion` (`int`, starts at `1`) |
| Soft delete | `deletedAt: timestamp \| null` on transactions, trades, warranties, parts and overhead expenses. Physical deletes are rare and always audited |
| Changes only | Clients keep a local copy of the finance reference collections (`accounts`, `paymentMethods`, `categories`, `portfolios`, `entities`, `categoryRules`, `cardStatements`, `thirdParties`, `recurring`) and of the tech ones (`clients`, `devices`, `workOrders`, `stockItems`, `overheadExpenses`, `claims`, `priceBook`, and in the app also `suppliers`) and ask the server only for `updatedAt >` their last sync. **Every write there sets `updatedAt: serverTimestamp()`, and every physical delete also sets `lastDeletionAt` of the domain (`finance/main` or `tech/main`)**, in the same batch: a deleted document never shows up in a query of changes. A script or a client that skips this leaves the others with old data for up to 30 days. An app that is already following the whole collection when `lastDeletionAt` changes keeps that listener, because the delete reaches it, and reads everything in full once at its next opening |
| Optional fields | Written as absent (not `null`) unless `null` carries meaning (`woNumber`, `deletedAt`) |
| Text limits | `description` ≤ 120 chars, `notes` ≤ 1000 chars, `summary` ≤ 200 chars (validated in rules for critical paths) |

## Tree

```mermaid
flowchart LR
  root(("(default)"))
  root --> F["finance"]
  root --> T["tech"]
  root --> C["testCatalog"]
  root --> B["bridge"]
  root --> N["notifications"]
  root --> A["audit"]
  root --> S["system"]

  F --> Fm["main 📄"]
  Fm --> F1["accounts"] & F2["paymentMethods"] & F3["transactions"] & F4["categories"] & F5["categoryRules"] & F6["entities"] & F7["thirdParties"] & F8["recurring"] & F9["cardStatements"] & F10["summaries"] & F11["netWorthSnapshots"]
  Fm --> F12["portfolios"] & F13["instruments"] & F14["trades"] & F15["savingsCertificates"] & F16["pprPlans"] & F17["challenges"] & F18["allocation"] & F19["warranties"] & F20["vehicles"] & F21["vehicleDeadlines"] & F22["writes"]
  F15 --> F15e["events"]
  F16 --> F16e["events"]
  F --> Fk["market 📄"] --> Fq["quotes"]

  T --> Tm["main 📄"]
  Tm --> T1["clients"] & T2["devices"] & T3["workOrders"] & T4["stockItems"] & T5["stockMovements"] & T6["overheadExpenses"] & T7["counters"] & T8["testSessions"] & T10["priceBook"] & T11["suppliers"] & T12["invoices"] & T13["claims"]
  T3 --> T3a["parts"] & T3c["photos"] & T3d["diagnostics"] & T3e["documents"]
  T10 --> T10a["observations"]

  C --> Cd["draft 📄"] --> Cd1["tests"] & Cd2["profiles"]
  C --> Cp["published 📄"] --> Cv["versions"]

  B --> Bm["main 📄"] --> Be["events"]
  N --> Nm["main 📄"] --> N1["schedule"] & N2["pushSubscriptions"]
  A --> Am["main 📄"] --> Ae["entries"]
  S --> Ss["settings 📄"]
```

📄 = document (anchor). Every other box is a collection.

---

## `system/settings` (document)

| Field | Type | Notes |
|---|---|---|
| `driveFolders` | map | `{ root, byPath: {"Finance/Receipts/2026/12": id} }`: Drive folder IDs (never searched by name). Every level has its own entry, and its ID is reserved here before the folder is created ([seq-drive-upload](../04-flows/seq-drive-upload.md)) |
| `lastBackupAt` | timestamp | Last backup in Drive. Drives the weekly auto-backup (R5) |
| `lastBackupFile` | map `DriveFileRef` | Last backup written in Drive |
| `lastDownloadAt` | timestamp | Last backup downloaded to a computer. Only for the reminder in "Hoje": the browser cannot tell whether the file was kept |
| `backupEncryptionEnabled` | bool | Passphrase is **never** stored |
| `idleLockMinutes` | int | Default 30 (5–120) |
| `dashboards` | map | Per app `{hub, finance, tech, test}`: `{hiddenCards: [], order: []}` for the "Hoje" screens ([08-daily-dashboards](../08-daily-dashboards.md)); the "Atenção" card is always shown. Contract: `dashboardLayout` of [`system.schema.json`](../../contracts/system.schema.json) |
| `testApp` | map | `{ apkVersion, apkSha256, versionJsonDeployedAt }`, written by the owner identity after a release check (shown in the Hub Test dashboard) |

## `finance` domain

> `finance/main`, `accounts`, `paymentMethods`, `categories` and `portfolios` are contracts: [`finance-setup.schema.json`](../../contracts/finance-setup.schema.json) is the source and both clients use the generated models. The tables below explain them.

### `finance/main` (document): finance settings

| Field | Type | Notes |
|---|---|---|
| `onboardingCompletedAt` | timestamp | Setup wizard finished, in the app or in the Hub. Every step writes at once, so without it only the invitation stays |
| `fundingKeyMap` | map `{fundingKey: accountId}` | Account of each Tech `fundingKey` (bridge). Changing it does not touch what is already confirmed |
| `alerts` | map | `{ warrantyDays: 30, vehicleOffsetsDays: [30,15,7], vehicleCountdownDays: 90, pprReminderDay: 28 }`. The card reminder follows the payment day of each card |
| `defaultPaymentMethodId` | string | Pre-selected in quick add |
| `netWorthGoals` | map `{"2027": cents}` | Annual net worth goals |
| `lastDeletionAt` | timestamp | Last physical delete in a reference collection (see "Changes only" above). A new value makes every client read those collections in full again |

### `finance/main/accounts/{accountId}`

| Field | Type | Req. | Notes |
|---|---|---|---|
| `name` | string | ✔ | e.g. "Numerário", "Conta à ordem", "Corretora A" |
| `type` | string enum | ✔ | `cash`, `checking`, `broker`, `emergencyFund`, `savingsCertificates`, `ppr`, `creditCard` |
| `institution` | string | | Bank or broker |
| `openingBalanceCents` | int | ✔ | Opening balance at `openingDate` (credit cards: negative = debt) |
| `openingDate` | string date | ✔ | |
| `balanceCents` | int | ✔ | Maintained with `increment()` in the same batch as each transaction |
| `operationalBufferCents` | int | | For the Calculadora (e.g. 50000). The only place buffers are stored |
| `includeInNetWorth` | bool | ✔ | |
| `creditCard` | map | | Only for `creditCard`: `{ limitCents, closingDay: 15, paymentDay: 16, paymentAccountId, openingStatementId }` |
| `order`, `archived` | int, bool | ✔ | UI |
| `color` | string | | `#RRGGBB` |

### `finance/main/paymentMethods/{methodId}`

| Field | Type | Notes |
|---|---|---|
| `name` | string | "Multibanco", "Cartão Corretora A", "MB Way"… |
| `accountId` | string | Account debited |
| `kind` | enum | `cash`, `debitCard`, `creditCard`, `mbway`, `transfer`, `directDebit` |
| `roundUp` | map | `{ enabled, stepCents: 100, multiplier: 1, destinationPortfolioId }`. Turning it on creates the portfolio `roundup-{accountId}` (one per account, `kind: roundUp`) in the same batch |
| `order`, `archived` | int, bool | UI |

### `finance/main/transactions/{txId}`

| Field | Type | Req. | Notes |
|---|---|---|---|
| `type` | enum | ✔ | `income`, `expense`, `transfer`, `investment`, `settlement` |
| `status` | enum | ✔ | `confirmed`, `pending` (recurring or bridge awaiting 1-tap confirmation), `skipped` (recurring month skipped, no effects) |
| `transactionDate` | string date | ✔ | Real date |
| `accountingMonth` | string month | ✔ | Report month (credit card rule). Stored: changing the closing day of a card does not move past transactions |
| `description` | string ≤120 | ✔ | |
| `entityId` / `entityName` | string | | Denormalised name for lists |
| `categoryId` | string | | Absent = "Por categorizar": counted in the month totals, but not in `byCategory` or `byGroup` |
| `categorySource` | enum | ✔ | `ruleCompound`, `ruleEntity`, `history`, `manual`, `uncategorized` |
| `amountCents` | int > 0 | ✔ | Always positive |
| `accountId` | string | ✔ | Source account |
| `paymentMethodId` | string | | |
| `toAccountId` | string | | Destination for `transfer`, and for `investment` into CA/PPR accounts |
| `direction` | enum | | `in` / `out`: required for `investment` (out = buy/contribution, in = sale/redemption) and `settlement` (in = third party pays me) |
| `statementId` | string | | Credit-card statement (`{accountId}_{closingMonth}`). Stored, like `accountingMonth` |
| `statementPayments` | map `<statementId, int>` | | Payment to a credit card (`transfer`): cents allocated to each statement. Adds up to `amountCents`. An edit or a delete reverses exactly this |
| `roundUp` | map | | `{ cents, skipped, portfolioId }` (expenses only) |
| `thirdParty` | map | | `{ thirdPartyId, sharePct (1–100), shareCents, fixed? }`. `fixed: true` when the owner typed the part in euros: `sharePct` is then only the nearest percentage. A settlement has 100% and no `fixed` |
| `recurringId` | string | | |
| `bridgeEventId` | string | | Set when created from the bridge (makes the transaction neutral). The ID of the document is then `bridge-{eventId}` |
| `warrantyId` | string | | Link to warranty |
| `receipt` | map | | `DriveFileRef` + `atcud`, `docType` (`FT`, `FS`, `FR`, `ND`, `NC`), `source` (`scan`, `file`). Shared with the warranty created from this expense ([receipt-scan](https://github.com/castros-labs/castros-finance/blob/main/docs/04-domain/receipt-scan.md)) |
| `receiptPending` | bool | | `true` while the receipt waits in the upload queue ("Fatura pendente") |
| `tradeId` | string | | Link to investment trade |
| `notes` | string ≤1000 | | Not indexed |
| `deletedAt` | timestamp \| null | | Soft delete; summaries are decremented |
| `version` | map | | `{ id, after? }`: a random id for each change that moves balances, and the id of the version it was made from. Absent until the first of these changes |

**Versions:** balances move by increments, so a change calculated from an old version of the transaction would count twice. Two devices can do that with the same transaction when one of them is offline. The rules therefore only accept a change of values, account, date, category, status, statement, Round Up, share or `deletedAt` when `version.after` is the version on the server. The whole batch is refused, and the client tells the owner to repeat it. Notes, the receipt and the name of the entity change without a version. The version is a random id and not a counter because a phone can queue several changes: if the first one is refused, a counter would let the second one in.

**Write pattern (one atomic batch):** transaction + `accounts/{id}.balanceCents` (and `toAccountId`) + `summaries/{accountingMonth}` + `cardStatements/{id}` (if card) + `entities/{id}.categoryStats.{cat}` + `thirdParties/{id}.balanceCents`, all with `increment()`, so the batch works offline, + a receipt in [`writes`](#financemainwriteswriteid), so a batch that is sent twice counts once. The Hub uses a server transaction instead: it only writes with a connection, reads what is stored first, and knows by the version (or the id, in a new transaction) whether its own write already got in. Shapes: [`finance-ledger.schema.json`](../../contracts/finance-ledger.schema.json) (transactions, summaries, statements); effects: [`finance-effects.json`](../../contracts/test-vectors/finance-effects.json).

### `finance/main/categories/{categoryId}`

| Field | Type | Notes |
|---|---|---|
| `name` | string | PT-PT label |
| `group` | enum | `essentials`, `lifestyle`, `activities`, `income`, `neutral` |
| `kind` | enum | `expense`, `income`, `activity` (both directions, e.g. Segunda Mão: reported apart from income/expense), `neutral` |
| `system` | bool | Neutral system categories ("Transferência", "Pagamento de Cartão", "Investimento", "Acerto Terceiros", "Castro's Tech") cannot be deleted |
| `icon`, `order`, `archived` | string, int, bool | UI. `icon` is a key that each client maps to its own icon set |

Seeded on onboarding with the 23 categories of [`contracts/seed/finance-categories.json`](../../contracts/seed/finance-categories.json): the 22 agreed in Phase 3 plus the neutral "castro's tech" used by the bridge (see `castros-finance/docs`).

### `finance/main/categoryRules/{ruleId}`

| Field | Type | Notes |
|---|---|---|
| `kind` | enum | `entityKeyword` (entity + keyword), `globalKeyword`, `entityType` (entity + transaction type) |
| `entityId` | string | Required for `entityKeyword` and `entityType` |
| `keyword` | string ≤60 | Required for `entityKeyword` and `globalKeyword`. Lower-case, without accents (`normalizeText`) |
| `transactionType` | enum | Required for `entityType`; optional filter for the keywords |
| `categoryId` | string | Result. The rule only counts for the transaction types that this category suits, and not while it is archived |
| `priority` | int | Lower = evaluated first (within the same level) |
| `enabled` | bool | |
| `source` | enum | `manual`, `learned` (created from a correction) |
| `hits`, `lastHitAt` | int, timestamp | Times it was applied (`increment`). Not lowered by an edit or a delete |

Shape: `financeCategoryRule` in [`finance-ledger.schema.json`](../../contracts/finance-ledger.schema.json). The 13 optional starter rules come from [`contracts/seed/finance-category-rules.json`](../../contracts/seed/finance-category-rules.json), with fixed IDs (`starter-{keyword}`).

### `finance/main/entities/{entityId}`

`name`, `normalizedName` (search, dedupe), `categoryStats: map<categoryId, int>` (history level of the algorithm, via `increment`), `lastUsedAt`, `defaultPaymentMethodId`, `nifs: string[]` (issuer NIFs: the entity's identity; a NIF belongs to one entity only, united on merge), `legalName` (optional, from the first receipt), `notes`, `deletedAt` and `mergingInto` (the entity this one was merged into; without `deletedAt`, the merge is still running). The Hub renames and merges in transactions of ≤ 400 documents that read the entities they change, and it re-points the rules and the `recurring` templates too. Created in the same batch as its first transaction. `lastUsedAt` uses the device's clock, to order the recent ones offline. Shape: `financeEntity` in [`finance-ledger.schema.json`](../../contracts/finance-ledger.schema.json). Edited in the Hub "ficha do comerciante" ([entities](https://github.com/castros-labs/castros-finance/blob/main/docs/04-domain/transactions-and-third-parties.md#entities-merchants)).

### `finance/main/thirdParties/{id}`

`name`, `openingBalanceCents` (what was to settle before the first transaction), `balanceCents` (positive = they owe the owner), `archived`. Shape: [`finance-setup.schema.json`](../../contracts/finance-setup.schema.json).

`balanceCents` = opening balance + the parts of the expenses − the parts of the incomes − settlements `in` + settlements `out`. The name is only here: a transaction stores the id, so a new name needs no other write.

### `finance/main/recurring/{id}`

`template` (what the owner typed: type, description, entity, category, amount, method or accounts, third party, "Sem Round Up", notes), `dayOfMonth` (1–28), `variableAmount` (the owner types the amount before confirming), `nextDueDate`, `lastGeneratedMonth`, `endMonth` (the last one; absent = no end), `active`. Shape: [`finance-ledger.schema.json`](../../contracts/finance-ledger.schema.json); vectors: [`finance-recurring.json`](../../contracts/test-vectors/finance-recurring.json).

When months are due, the app or the Hub, whichever opens first, creates their `pending` transactions `rec-{id}-{YYYY-MM}` in one write per template, together with the final `nextDueDate` and `lastGeneratedMonth`. The write has one receipt per month, with the same id (`writes/rec-{id}-{YYYY-MM}`), and a receipt can only be created once: a second device that tries one of those months is refused whole, so it never turns a confirmed transaction back into a pending one. The refused device then moves `nextDueDate` past the months that have a receipt, only forward, and creates the ones still missing. The app does it in a batch, so that it works offline; the Hub in a server transaction that reads the receipts first and creates only the missing months.

### `finance/main/cardStatements/{accountId}_{YYYY-MM}`

`accountId`, `accountingMonth`, `periodStart` (day 16 of the previous month), `periodEnd` (day 15), `totalCents`, `paidCents` (both via `increment`), `status` (`open` → `closed` → `paid`), `closedAt`, `paidAt`.

The opening debt of a card is in `totalCents` of the statement of its opening date (`accounts/{id}.creditCard.openingStatementId`), so the dues of all the statements add up to the debt of the card. `status` is written when an app opens and can be behind: clients calculate it from the dates and the amounts, with the credit carried from older statements. Rules: [credit card cycle](https://github.com/castros-labs/castros-finance/blob/main/docs/04-domain/credit-card-cycle.md); vectors: [`finance-card-statements.json`](../../contracts/test-vectors/finance-card-statements.json).

### `finance/main/summaries/{YYYY-MM}`

| Field | Type | Notes |
|---|---|---|
| `incomeCents`, `expenseCents` | int | Excludes neutral and activity categories, third-party shares and bridge transactions |
| `activityInCents`, `activityOutCents` | int | Categories of kind `activity` (Segunda Mão) |
| `neutralCents` | int | Transfers, card payments, investments, settlements, bridge |
| `investedCents`, `roundUpCents` | int | |
| `byCategory` | map `<categoryId, int>` | Income and expense categories. What is missing to the totals is "Por categorizar" |
| `byGroup` | map `<group, int>` | |
| `incomeByDay`, `expenseByDay`, `activityByDay` | map `<"01"…"31", int>` | The same amounts by day (activities: in minus out), to compare with the same day of the previous month without reading transactions. A card purchase dated before the accounting month counts on day `01`. Months recorded before `contracts-v0.10.0` do not have them |
| `txCount` | int | |

### `finance/main/writes/{writeId}`

`at` (= request time) and nothing else. A receipt: **every batch that writes under `finance/main` creates one**, with an auto-ID (the one that creates a month of a recurring transaction has a fixed ID, see `recurring` above), whoever writes it (Finance app, Hub). The exception is a **transaction** that reads what it depends on, as the confirmation of a bridge event and the rename and the merge of entities in the Hub do: the server refuses it if any of them changed, so one that is sent twice does not count twice.

`increment()` is not idempotent, and the SDKs send a batch again when its confirmation is lost, with nothing that tells the server it is the same one. The rules only let a receipt be created. In a repeated batch it already exists, so the server refuses the batch as a whole with `permission-denied`. The client then reads the receipt from the server: if it exists, the batch had been applied and there is no error to show.

Receipts are never changed or deleted, and no screen reads them.

### `finance/main/netWorthSnapshots/{YYYY-MM}`

Written by the app at the first open of a new month: `liquidityCents`, `emergencyFundCents`, `etfCents`, `savingsCertificatesCents`, `pprCents`, `creditCardDebtCents`, `totalCents`, `goalCents`, `createdAt`.

### Wealth collections

| Collection | Key fields |
|---|---|
| `portfolios/{id}` | `name`, `platformLabel` (free text, e.g. "Corretora A"), `accountId`, `kind` (`etf`, `challenge`, `investedCashback`, `pie`, `roundUp`), `archived`; managed plans (`pie`, `investedCashback`, `roundUp`) also keep `contributedCents` (increment), `currentValueCents`, `lastValueUpdateOn` |
| `instruments/{id}` | ID = ticker with `.` kept (e.g. `VWCE.DE`). `ticker`, `name`, `isin`, `exchange`, `currency` (`EUR`), `quoteSource` (`yahoo`), `active` |
| `trades/{id}` | `portfolioId`, `instrumentId`, `tradeDate`, `side` (`buy`, `sell`), `quantityMicros`, `unitPriceMicros`, `feesCents`, `totalCents`, `source` (`manual`, `challenge`, `opening`: no cash movement), `challengeMonth`, `transactionId`, `notes`, `deletedAt` |
| `savingsCertificates/{lotId}` | `series` (`F`), `subscriptionDate`, `principalCents`, `units`, `gracePeriodEndsOn`, `accumulatedNetInterestCents`, `currentBalanceCents`, `nextCapitalizationOn`, `status` (`active`, `redeemed`), `accountId` |
| `savingsCertificates/{lotId}/events/{id}` | `date`, `kind` (`capitalization`, `redemption`, `balanceUpdate`), `netInterestCents`, `balanceAfterCents` |
| `pprPlans/{id}` | `name`, `holder` (`self`, `other`), `holderLabel` (free text, e.g. "Familiar A"), `trackingOnly`, `monthlyContributionCents`, `interestReminderDay` (28), `investedCents`, `currentValueCents`, `lastValueUpdateOn`, `accountId` |
| `pprPlans/{id}/events/{id}` | `date`, `kind` (`contribution`, `interest`, `valueUpdate`), `amountCents`, `valueAfterCents` |
| `challenges/{YYYY}` | `annualGoalCents`, `weeklyFactorMicros`, `months: {"01": {weeks, targetCents, done, doneOn, tradeIds}}`, `currentValueCents`, `lastValueUpdateOn` |
| `allocation/settings` | `commitments: [{name, amountCents, kind, destinationAccountId}]` |
| `warranties/{id}` | `product`, `store`, `purchaseDate`, `warrantyMonths` (default 36), `expiresOn` (stored for queries), `priceCents`, `owner` (free text, e.g. "Eu", "Familiar A"), `transactionId`, `invoice` (`DriveFileRef`), `invoicePending`, `notes`, `deletedAt` |
| `vehicles/{id}` | `name` (alias, e.g. "Viatura A"), `owner` (`self`, `other`), `ownerLabel` (free text), `plate` (optional), `archived` |
| `vehicleDeadlines/{id}` | `vehicleId`, `kind` (`iuc`, `insurance`, `inspection`, `maintenance`), `dueDate`, `recurrenceMonths` (12), `lastDoneOn`, `odometerKm`, `notes` |

### `finance/market` (document) and `finance/market/quotes/{ticker}`

| Path | Field | Type | Writer |
|---|---|---|---|
| `finance/market` | `activeTickers` | array<string> | Owner apps (tickers with quantity > 0, **no quantities**) |
| `quotes/{ticker}` | `ticker` | string (= doc ID) | **bot** |
| | `priceMicros` | int > 0 | bot |
| | `currency` | string (`EUR`) | bot |
| | `asOf` | timestamp | bot (market time of the price) |
| | `source` | enum `yahoo`, `fallback` | bot |
| | `fetchedAt` | timestamp | bot |

## `tech` domain

### `tech/main` (document): Tech settings

> `security` and `lastDeletionAt`, `clients` and `devices` are contracts: [`tech-setup.schema.json`](../../contracts/tech-setup.schema.json) is the source and the clients use the generated models. So are `workOrders`, their `parts` and `counters`, in [`tech-work-order.schema.json`](../../contracts/tech-work-order.schema.json), `priceBook` with its observations, in [`tech-price-book.schema.json`](../../contracts/tech-price-book.schema.json), `photos`, `documents` and `invoices`, in [`tech-files.schema.json`](../../contracts/tech-files.schema.json), and `claims`, in [`tech-claims.schema.json`](../../contracts/tech-claims.schema.json), with the fields that exist today. The other settings join the contract with their slices of R2.

| Field | Type | Notes |
|---|---|---|
| `documents` | map | `{ phoneE164, website, conditions[] }`, all optional: the contact on top of the PDFs and the conditions of the intake receipt, at most 10 of 300 characters. Without `conditions`, the default ones |
| `fundingSources` | array `[{key, label}]` | Absent until the owner changes them, with the defaults `cash` and `checking`. A key never changes. e.g. `cash` "Numerário", `checking` "Conta à ordem", `cardB` "Cartão B". Keys travel in bridge events |
| `paymentMethodFunding` | map | WO payment method → funding key, e.g. `{cash: "cash", mbway: "checking", transfer: "checking"}` |
| `alerts` | map | `{ stalledDays: 14, readyDays: 7, partLateDays: 14, claimStalledDays: 14 }`, 1 to 90 each; without it, these defaults. `claimStalledDays` is written only when it is not 14, because older versions of the app refuse it. Contract: `techAlerts` of [`tech-setup.schema.json`](../../contracts/tech-setup.schema.json). `testSessionOpenHours: 24` joins with test sessions |
| `pricing` | map | `{ brackets: [{upToCents: 5000, rateBp: 1000}, {upToCents: 15000, rateBp: 600}, {upToCents: null, rateBp: 300}], minMarginCents: 100, maxMarginCents: null, lineRoundingStepCents: 100, totalStepCents: 500, defaultLaborCents: 2000, competitorBrackets: [{upToCents: 5000, rateBp: 8500}, {upToCents: 15000, rateBp: 8000}, {upToCents: 30000, rateBp: 7500}, {upToCents: null, rateBp: 7000}], competitorCeilingGapBp: 1000, competitorStepCents: 500, minProfitCents: 2000, referenceShops: [{id, name, includesLabor, active}], referenceStaleAfterDays: 60, marginProfiles: [{id, name, mode, value}] }`. Shop names live only here (real data). Internal only |
| `defaultRepairWarrantyDays` | int | 90 |
| `security` | map | `{ biometricLock: false, flagSecure: false }`. The phone keeps a copy, to lock before there is a session |
| `lastDeletionAt` | timestamp | Last physical delete in a reference collection: today a client, a device or a work order (see "Changes only" above) |
| `intakeConditions` | array<string> | Printed on the intake receipt |
| `branding` | map | `{ name: "castro's tech", logoAsset: "logo-v1" }` |

### `tech/main/clients/{clientId}`

`name`, `nameNormalized` (lower-case, no accents: search and dedupe), `phoneE164`, `email`, `notes`, `anonymizedAt`, `referral {answer: {source: client|person|socialMedia|search|walkIn|site|businessCard|returning|other|unknown, referredByClientId, referredByName, note}, recordedAt, history: [{at, from, to}]}` (`from` and `to` are answers; the last 50), `referralRewards [{on, note}]`. How many clients this one recommended is counted from their answers, never stored; its number of WOs and the last one come from `workOrders`. `anonymizedAt` arrives with its slice. A client is physically deleted only when it never had a WO and recommended nobody, with its devices. Anonymisation replaces `name` with "Cliente anonimizado", deletes `phoneE164`, `email`, `notes`, `referral.answer.referredByName`, `referral.answer.note`, the same fields in `referral.history` and `referralRewards`, keeps referral links between clients for statistics, and propagates to `clientSnapshot` in the WOs.

### `tech/main/devices/{deviceId}`

`clientId`, `category` (`accessory`, `phone`, `laptop`, `desktop`, `tablet`, `smartwatch`, `console`, `other`; required), `brand`, `model` (at least one of the two), `serialOrImei`, `notes`, `unlockCode {type: pin|password|pattern, value, updatedAt, updatedInWo}` (hobby scope, owner-only, hidden in the UI until "Mostrar", never in documents or exports; deleted on anonymisation, [ADR-0010](../adr/0010-device-unlock-code-hobby-scope.md)).

### `tech/main/suppliers/{supplierId}`

`name`, `website`, `contact`, `notes`, `warranty {unit: days|months, value}` (null = no warranty), `returnShippingRefundCapCents` (null = no known limit), `defaultCarrier`, `active`. Its open and accepted claims are counted from `claims`, never stored.

### `tech/main/workOrders/{woId}`

| Field | Type | Req. | Notes |
|---|---|---|---|
| `woNumber` | string \| null | ✔ | `WO-0001`… `null` while provisional |
| `provisionalNumber` | string | ✔ | `WO-TMP-XXXX` (4 random chars of `0-9A-Z`). Every WO has one: in the app it is the first number, also online; a WO created in the Hub gets the final one at once and never shows it |
| `numberStatus` | enum | ✔ | `provisional`, `final` |
| `clientId`, `deviceId` | string | ✔ | |
| `clientSnapshot` | map | ✔ | `{ name, phoneE164 }` for PDFs (cleared on anonymisation) |
| `deviceSnapshot` | map | ✔ | `{ category, brand, model, serialOrImei }`. Both as they were at intake: the client and the device of a WO never change |
| `status` | enum | ✔ | `received`, `diagnosing`, `awaitingApproval`, `awaitingParts`, `awaitingRepair`, `repairing`, `ready`, `delivered`, `closed` (Concluída: cancelled, with reason), `inWarranty` |
| `statusHistory` | array `[{status, at, note}]` | ✔ | ≤ 50 entries; not indexed. Grows with `arrayUnion`, so two devices never erase each other's entries: sort by `at` when reading. `note` is the reason of a step back or a cancellation, or the answer about the unlock code |
| `lastStatusChangeAt` | timestamp | ✔ | Stalled/ready alerts |
| `receivedOn` | date | ✔ | |
| `reportedProblem`, `visibleDamage`, `diagnosis`, `resolution` | string | | |
| `quote` | map | | Snapshot when sent: `{ lines: [{partId, description, quantity, clientUnitCents, isGift}], laborCents, shippingCents, totalCents, sentOn, approvedOn, channel: whatsapp\|call\|inPerson }` (client prices only, whole euros; total multiple of 5 €). `partId` is the id of the line and later of the part. `laborCents` is negative when the total is below the parts |
| `quoteInternal` | map | | Owner-only result of the pricing engine at send time: `{ input (what the owner typed: lines with cost, margin, gift host and shop prices, `shippingCostCents`, `laborCents`, `totalCents`), mode: auto\|manual (`manual` = total typed), roundedTotalCents, adjustments: [{step: plus5\|minus5\|keep\|stop, totalCents, reason}], comparison: {cheapestShopId, competitorTotalCents, targetCents, ceilingCents, ratioBp, status: competitive\|close\|aboveCompetitor\|incomplete}, partsCostCents, profitCents, warnings[] }` |
| `quoteDraft` | map | | A quote not sent yet, with the shape of `quoteInternal.input` |
| `previousQuote` | map | | `{ quote, internal, status }`: the approved quote and the state it had, while a newer one waits for the client. Put back if the client declines |
| `finalPriceCents`, `laborCents`, `shippingClientCents` | int | | Total (multiple of 5 €) = Σ client part prices + shipping charged (cost rounded up to the euro) + labour. Labour starts at 20,00 € and absorbs rounding and the competitor adjustment. Written when the quote is approved, or typed at the delivery |
| `partsCostCents`, `partsClientCents`, `shippingCostCents` | int | ✔ | Written with the parts when a quote is approved or taken back; maintained with `increment()` once parts are added one by one (cost includes gifts; client excludes them) |
| `warrantyCost` | map | | `{ partsCents, shippingCents }`: the share of `partsCostCents` and `shippingCostCents` bought during a return in warranty. It counts in the profit of the month of `redeliveredOn`. Absent when there is none |
| `payment` | map | ✔ | `{ status: unpaid\|partial\|paid\|settled\|depositToRefund, paidCents, depositCents }`. The last two states are of a cancelled WO. Summary when the WO was last written: readers add it up from `payments` |
| `payments` | map `<paymentId, payment>` | | `{ kind: deposit\|payment\|refund, amountCents, method: cash\|mbway\|transfer, receivedOn, fundingKey, eventId, annulledAt }`. `paymentId`: digits only, unique without a connection. Clients write **only the key of the payment they change**, so two devices keep both. Never deleted: `annulledAt` stops it from counting. `eventId` is its current bridge event |
| `openOrders` | map `<partId, order>` | | What is on its way: `{ description, orderedOn, expectedOn }`. The bench shows late orders without reading the parts. Clients write **only the key of the part they change** |
| `deliveredOn` | date | | First delivery: profit date |
| `redeliveredOn` | date | | Last delivery after a return in warranty |
| `repairWarranty` | map | ✔ | `{ enabled, days, until }`. `until` exists after the delivery. A later delivery only moves it when a part was replaced |
| `closure` | map | | Status `closed`: `{ outcome: "cancelled", reason: quoteDeclined\|noRepairPossible\|partUnavailable\|clientGaveUp\|other, note (of `other`), closedOn, undecidedParts }`. `undecidedParts`: bought parts whose destination is still to choose. The loss is not stored: readers add up parts + shipping + return shipping − refunds (WO profit = −loss) |
| `returnShipments` | map `<number, shipment>` | | Parts sent back to suppliers: `{ supplierId, supplierName, partIds, sentOn, trackingNumber, shippingCents, shippingFundingKey, shippingEventId, refund: expected\|received\|none, refundCents, refundedOn, refundFundingKey, refundEventId }`. Outside `closure`, so it survives a reopening. Clients write **only the key of the shipment they change** |
| `warrantyReopenCount` | int | ✔ | Number of `inWarranty` cycles |
| `driveFolderId` | string | | Created only after the final number |
| `photoCount` | int | ✔ | ≤ 20 |
| `activeDiagnostics` | map | | `{ pre: diagnosticId, post: diagnosticId }` (latest **completed** by default; cancelled reports never become active) |
| `publicTrackingPending` | bool | | Set with each change of state, contact or final number; cleared when [`publicTracking`](#public-project) is confirmed. Queried on start |
| `publicTrackingIds` | array<string> | | Hashes written for this WO, to delete them when a contact changes or on anonymisation |
| `reviewInvite` | map | | `{ token, createdAt, sharedAt }`. The token exists only here and in the link sent to the client |
| `testSessionCount` | int | | Next test session number (`increment()`); sessions are `#1`, `#2`… |

A WO is physically deleted only in `received` (created by mistake), with a connection, and audited. Its number is not used again. Later it is cancelled instead (`closed`).

**How a change of state or payment is written.** The apps use one batch, which also works without a connection. The Hub uses one server transaction, only with a connection: it reads the WO, its parts, the stock items, the claims and the `bridge` events involved, works the change out from them, and writes the same fields, ids and stock movements as the app. If the state, the quote or the payment is no longer what the owner saw, it refuses and writes nothing; if its own change is already there, because the answer was lost, it writes nothing more. Whoever changes a part also writes its WO, so reading the WO in the transaction is enough to notice it.

### Work order subcollections

| Path | Key fields |
|---|---|
| `…/parts/{partId}` | Created when the quote is approved, with the id of the quote line. `source` (`purchase`, `stock`), `stockItemId`, `supplierId`, `supplierName`, `description`, `partType`, `priceBookId`, `quantity`, `unitCostCents` (base cost, may be 0), `shippingCents`, `margin` (`{mode: auto\|percent\|amount\|price, value, profileId}`, internal), `clientUnitCents` (frozen at approval, whole euros), `isGift`, `giftHostPartId`, `isExtra` (added outside the quote) with `isWarrantyWork` (while in Em Garantia), `isDropped` (bought or arrived, but it is not in the approved quote): costs that are not charged, `state` (`planned` pendente de compra, `ordered`, `received`, `installed`, `keptInInventory`, `returnedToSupplier`, `backToStock`), `orderedOn`, `orderRef`, `trackingNumber`, `expectedOn`, `receivedOn` (starts the supplier warranty), `installedOn`, `warranty` (`{unit: days\|months, value}` from the supplier, editable), `warrantyUntil`, `replacesPartId` (a replacement that came from a claim), `stockMovementId` (its last stock movement), `keepOnArrival` (on its way when the WO was cancelled: enters stock when it arrives), `expensedUnits` and `expensedWoIds` (stock units whose cost was already booked by those cancelled WOs: count 0 in this WO's cost), `fundingKey` (absent when it was already paid: no event), `bridgeEventId` (its current event; stays after a cancelled purchase, so the next one never reuses a reversed ID), `deletedAt`. The fields of a purchase are written together |
| `…/photos/{photoId}` | `kind` (`intake`, `during`, `output`; `supplierInvoice` only in old ones: the invoice now belongs to the purchase, in `invoices`), `file` (`DriveFileRef`, absent while it waits on the phone that took it), `takenAt`. Max 20 per WO. The videos are in `claims` |
| `…/diagnostics/{diagId}` | `source` (`qr`, `checklist`), `outcome` (`completed`, `cancelled`), `testSessionId`, `cancellation {reasonCode, reasonText}` (from the QR `x` block), `phase` (`pre`, `post`), `importedAt`, `importedVia` (`tech`, `hub`), `sha256` (of `rawQr`, duplicate detection), `catalogVersion`, `platform`, `profileCode`, `mode`, `device {manufacturer, model, os}`, `startedAt`, `durationSec`, `results [{index, code, status, value, note}]`, `battery {…}`, `summary {passed, failed, skipped, notApplicable}`, `rawQr` (≤ 5000 chars, not indexed), `supersedesId` |
| `…/documents/{docId}` | `kind` (`intakeReceipt`, `serviceSummary`), `version` (1, 2, 3… of its kind), `generatedAt`, `numberAtGeneration`, `inputHash` (SHA-256 of what the PDF says about the repair; detects "desatualizado"), `file` (`DriveFileRef`, absent while it waits on the phone). Later: `includesDiagnostics` (R3), `deletedForGdprAt` |

### Other Tech collections

| Collection | Key fields |
|---|---|
| `stockItems/{id}` | One per part type and model: ID as in `priceBook`. `category`, `model`, `partType`, `description`, `quantityOnHand` (`increment`, may be negative), `avgUnitCostCents` (pricing cost), `expensedQuantity` (`increment`: units kept from cancelled WOs, consumed first at cost 0), `expensedWoIds` (those WOs, ≤ 20), `lowStockThreshold`, `archived` |
| `stockMovements/{id}` | **Create only.** `itemId`, `kind` (`in`, `out`, `adjust`), `quantity` (signed), `unitCostCents`, `expensedUnits`, `undoes` (movement it takes back), `movedOn`, `at` (order of the average), `woId`, `partId`, `note` (reason of an `adjust`). Of a lot: `totalCents` (shipping included), `supplierId`, `supplierName`, `fundingKey` (event `stk-{id}`). ID of a movement of a part: `{partId}-{n}`, and of the replacement of a claim: `claim-{partId}-{n}`, the same on every phone |
| `priceBook/{entryId}` | Price book fed by every quote line. ID = `partKey` with `/` as `-`: the same part is never written twice. `partKey` (normalised `category\|model\|partType`, or the description instead of the type for `accessory` and `other`), `deviceCategory`, `model`, `partType`, `description`, `comparable` (bool), `competitors` (map `shopId → {priceCents, observedOn, note}`: service prices, labour included), `lastCostCents`, `lastClientUnitCents`, `lastMargin` (as in a part), `lastStatus` (comparison of the last quote), `lastQuotedOn`, `quotedIn` (WO ids, `arrayUnion`). Internal only |
| `priceBook/{entryId}/observations/{id}` | Append-only history, ID `cost-{woId}-{date}` or `{shopId}-{date}`. Merging two entries in the Hub moves it to the one that stays: `kind` (`competitor`, `cost`), `shopId`, `priceCents`, `observedOn`, `woId` |
| `overheadExpenses/{id}` | "Consumíveis & Ferramentas" tab (never linked to a WO): `kind` (`consumable`, `tool`), `spentOn`, `store`, `description`, `quantity`, `totalCents` (all of it, shipping included), `fundingKey` (absent: already paid, no event), `bridgeEventId`, `notes`, `deletedAt`. Only of a tool: `warrantyUntil`, `gone` (`{on, reason: broken\|sold\|lost}`) |
| `invoices/{id}` | Invoice of a supplier, always a PDF, of **one** purchase: `woId` with `partIds` (one invoice can be of several parts bought together), `stockItemId` with `movementId` (a lot), or `expenseId`. `addedAt`, `file` (`DriveFileRef`, absent while it waits on the phone that has it). At most 5 per purchase (checked by the app). Deleted for good when it is removed or its purchase annulled, and the file goes to the trash of the Drive. A collection of its own because a movement of stock never changes, so a lot could not get its invoice later |
| `claims/{partId}` | Claim to a supplier about one part (RMA), internal only. `woId`, `partName`, `supplierId`, `supplierName`, `boughtOn` (of a part from the stock, when known), `warrantyUntil`, `openedOn`, `description`, `status` (`exceptionRequested`, `exceptionRefused`, `rmaOpen`, `shipped`, `confirmedReplacement`, `confirmedRefund`, `rejected`), `isException`, `exceptionDecidedOn`, `rmaNumber`, `rmaOpenedOn`, `instructions`, `shipment` (`{shippedOn, carrier, trackingNumber, shippingCents, fundingKey}`), `proof`, `resolvedOn`, `partRefund` and `shippingRefund` (`{state: expected\|received\|none, amountCents, receivedOn, fundingKey}`), `replacement` (`{receivedOn, partId}` or `{receivedOn, stockItemId, movementId}`), the last event id of each kind of money, `videos` (map `id → {addedAt, file}`; at most 5 in all the claims of a WO, checked by the app), `deletedAt`. `proof` and each video get their `file` (`DriveFileRef`) when they are in the Drive. A collection of its own: the list, the alerts and the profit read it without opening every WO, and older versions of the app go on reading the parts |
| `counters/workOrders` | `next` (int). The prefix `WO-` and the 4 digits are fixed |
| `testSessions/{token}` | ID = token (12 chars `[A-Za-z0-9_-]`, single use). Every Castro's Test / `/check` session and every checklist run of a WO: `woId`, `seq`, `phase` (`pre`, `post`), `status` (`open`, `imported`, `cancelledInTest`, `cancelledInTech`), `createdAt`, `closedAt`, `diagnosticId`, `cancellation {source: test\|tech, reasonCode 1–6, reasonText ≤ 60, cancelledAt}`, `linkedManually`. Never deleted; open ≥ 24 h → alert `testSessionOpen` |

## `testCatalog` domain

| Path | Content |
|---|---|
| `testCatalog/draft` (doc) | `updatedAt`, `dirty` (unpublished changes) |
| `testCatalog/draft/tests/{code}` | `code` (`^[A-Z0-9_]{3,16}$`, immutable once published), `index` (assigned once, at first publication, as the next free position; never reused), `namePt`, `descriptionPt`, `kind` (`A`, `S`, `M`), `platforms` (`android`, `webMobile`, `webLaptop`, `tech`), `params` (map), `steps` (array<string>), `enabled` (false = retired: stays in every new snapshot at its index but cannot be in a profile) |
| `testCatalog/draft/profiles/{code}` | `code`, `namePt`, `deviceCategory`, `platform`, `items [{code, required, order}]`, `enabled` |
| `testCatalog/published` (doc) | `latestVersion`, `latestPublishedAt`, `latestChecksum` |
| `testCatalog/published/versions/{n}` | Immutable snapshot, exactly [`test-catalog.schema.json`](../../contracts/test-catalog.schema.json) |
| `testCatalog/stats/months/{YYYY-MM}` | Owner-only aggregates for the Hub Test dashboard, updated with `increment()` when a diagnostic is imported: `sessionsImported`, `sessionsCancelled`, `failedByCode {code: n}`, `byCategory {phone: n}` |

The platform `tech` marks manual checklists (Consola, Desktop, Smartwatch, Outros) consumed by Castro's Tech.

## `bridge`, `notifications`, `audit`

| Path | Content |
|---|---|
| `bridge/main/events/{eventId}` | Exactly [`bridge-event.schema.json`](../../contracts/bridge-event.schema.json), plus `createdAt`/`updatedAt` |
| `notifications/main/schedule/{itemId}` | ID deterministic (e.g. `fin-vdl-{deadlineId}`, `tech-wo-{woId}-ready`). `module` (`finance`, `tech`), `kind`, `dueAt`, `offsetsDays` (array<int>), `active`, `lastNotified {offset, at}`. **No names, amounts or text**. Not written yet: it comes with the Web Push |
| `notifications/main/pushSubscriptions/{subId}` | `endpoint`, `keys {p256dh, auth}`, `deviceLabel`, `createdAt`, `invalidAt` |
| `audit/main/entries/{entryId}` | `at` (= request time), `app` (`hub`, `finance`, `tech`, `script`), `action` (`delete`, `bridgeReversal`, `anonymize`, `catalogPublish`, `restore`, `securitySetting`, `recategorize`, `ownerClaim`), `targetPath`, `summary` (≤ 200, no amounts or personal data) |

## Size and volume estimates (single user)

| Collection | Docs / year | Avg size | Notes |
|---|---|---|---|
| `transactions` | ~2 500 | 0.6 KB | ≈ 1.5 MB/year |
| `workOrders` (+ subcollections) | ~80 WOs, ~600 docs | 1–5 KB | Diagnostics up to ~8 KB |
| `summaries` | 12 | 1 KB | The Finance dashboards read these |
| `overheadExpenses` | ~50 | 0.3 KB | With the WOs, they give the profit of the Tech |
| `tech/main/invoices` | ~100 | 0.4 KB | Read only while the page of their purchase is open |
| `tech/main/claims` | ~10 | 1.5 KB | On the phone like the WOs: opening the app reads only what changed |
| `finance/main/writes` | ~5 000 | 0.2 KB | ≈ 1 MB/year. One per batch, never read by a screen |
| Everything | — | — | **< 20 MB after 5 years**, i.e. ~2% of the 1 GiB Spark limit |

---

## Public project

> Projects `castros-labs-public-dev` and `castros-labs-public`, separate from everything above ([ADR-0015](../adr/0015-public-site-separate-project.md)). Implementation: [`firebase/public/`](../../firebase/public/). Days are **UTC** days, the only calendar the rules can compute.

```mermaid
flowchart LR
  root(("public project"))
  root --> S["site"]
  S --> Sd["draft 📄"] & Ss["settings 📄"] & Sp["published 📄"]
  Sp --> Sv["versions"]
  root --> G["gallery"] & M["messages"] & ML["messageLimits"] & L["leads"] & LL["leadLimits"] & RI["reviewInvites"] & R["reviews"] & PT["publicTracking"] & ST["siteStats"]
```

| Path | Content |
|---|---|
| `site/draft` (doc) | What the owner is editing: `texts`, `area`, `travel`, `steps`, `services`, `works`, `features`, with the shapes of [`site-content.schema.json`](../../contracts/site-content.schema.json), plus `updatedAt` and `schemaVersion` |
| `site/settings` (doc) | `formsOpen` (bool). Off, or missing, closes quote requests and reviews at once, without a publication. `messagesOpen` (bool): the same for the contact page only |
| `site/published` (doc) | `latestVersion`, `latestPublishedAt`. Public |
| `site/published/versions/{n}` | Immutable, exactly [`site-content.schema.json`](../../contracts/site-content.schema.json), at most 1 MiB. Public. Older versions are deleted when something published is withdrawn |
| `gallery/{imageId}` | `webp` (bytes, ≤ 200 KB, no EXIF), `width`, `height`, `published` (bool: public only when true), `createdAt`, `schemaVersion`. The build turns each one into a static file |
| `messages/{messageId}` | Exactly [`site-message.schema.json`](../../contracts/site-message.schema.json). Deleted 90 days after `createdAt` ([ADR-0016](../adr/0016-contact-messages-before-final-test.md)) |
| `messageLimits/{YYYY-MM-DD}` | `count` (≤ 50), `lastMessageId`. Moves in the same batch as each message. Deleted after 7 days |
| `leads/{leadId}` | Exactly [`lead.schema.json`](../../contracts/lead.schema.json). Deleted after the conversion or 90 days after `createdAt` |
| `leadLimits/{YYYY-MM-DD}` | `count` (≤ 50), `lastLeadId`. Moves in the same batch as each request. Deleted after 7 days |
| `reviewInvites/{token}` | [`review.schema.json#/$defs/reviewInvite`](../../contracts/review.schema.json). Token: 22 random base64url characters. No personal data |
| `reviews/{token}` | Exactly [`review.schema.json`](../../contracts/review.schema.json). One per invite |
| `publicTracking/{sha256}` | Exactly [`public-tracking.schema.json`](../../contracts/public-tracking.schema.json). ID: `sha256("WO-0042\|contact")`, one document per contact ([vectors](../../contracts/test-vectors/public-tracking.json)). Deleted 90 days after the end of the warranty or the closure, or on anonymisation |
| `siteStats/{YYYY-MM-DD}` | `total` (≤ 2000), `pages {home: n}`, `sources {direct: n}`, `lastPage`, `lastSource` (the pair of the last visit, which lets the rules check the `+1`). About 400 bytes a day, kept |

Messages are cleaned by the Hub, and leads, reviews and invites by the Hub and Castro's Tech when they open: Spark has no scheduled job that may write here.
