# Firestore indexes

> Source: [`firebase/firestore.indexes.json`](../../firebase/firestore.indexes.json). Single-field indexes are automatic; only composite indexes and exemptions are declared. Composite indexes apply to every collection with that ID (`queryScope: COLLECTION`).

## Composite indexes

| # | Collection | Fields | Query it serves |
|---|---|---|---|
| 1 | `transactions` | `accountingMonth` ↑, `transactionDate` ↓ | Monthly list (dashboard drill-down, month view) |
| 2 | `transactions` | `accountId` ↑, `transactionDate` ↓ | Account statement |
| 3 | `transactions` | `status` ↑, `transactionDate` ↑ | Pending items (recurring and bridge) to confirm |
| 4 | `transactions` | `categoryId` ↑, `accountingMonth` ↑, `transactionDate` ↓ | Category drill-down in a month |
| 5 | `transactions` | `statementId` ↑, `transactionDate` ↑ | Credit-card statement detail |
| 6 | `transactions` | `thirdParty.thirdPartyId` ↑, `transactionDate` ↓ | Third-party balance history (acertos) |
| 7 | `transactions` | `entityId` ↑, `transactionDate` ↓ | Entity history (and rebuilding the categorisation history) |
| 8 | `categoryRules` | `enabled` ↑, `priority` ↑ | Rule engine load (cached locally) |
| 9 | `trades` | `portfolioId` ↑, `tradeDate` ↑ | Portfolio positions and average cost |
| 10 | `trades` | `instrumentId` ↑, `tradeDate` ↑ | Instrument history |
| 11 | `vehicleDeadlines` | `vehicleId` ↑, `dueDate` ↑ | Deadlines per vehicle |
| 12 | `warranties` | `deletedAt` ↑, `expiresOn` ↑ | Active warranties ordered by expiry |
| 13 | `workOrders` | `status` ↑, `lastStatusChangeAt` ↑ | Kanban per status and stalled / ready alerts |
| 14 | `workOrders` | `clientId` ↑, `receivedOn` ↓ | Client history |
| 15 | `workOrders` | `deviceId` ↑, `receivedOn` ↓ | Device history |
| 16 | `workOrders` | `payment.status` ↑, `deliveredOn` ↑ | "Valor por receber" and "Entregue mas não paga" alerts. `payment` is a summary: the reader confirms it with `payments` |
| 17 | `stockMovements` | `itemId` ↑, `movedOn` ↓ | Stock item ledger |
| 18 | `diagnostics` | `phase` ↑, `importedAt` ↓ | Latest diagnostic per phase (versions) |
| 19 | `events` | `status` ↑, `occurredOn` ↑ | Bridge inbox (pending) |
| 20 | `schedule` | `active` ↑, `dueAt` ↑ | `daily-push` job and alert lists |
| 21 | `entries` | `app` ↑, `at` ↓ | Audit filtered by app |
| 22 | `entries` | `action` ↑, `at` ↓ | Audit filtered by action |

## Single-field exemptions (`fieldOverrides`)

These fields are never queried. Exempting them saves index writes and storage:

| Collection | Field | Why |
|---|---|---|
| `transactions` | `notes` | Free text |
| `workOrders` | `statusHistory`, `reportedProblem`, `diagnosis`, `resolution` | Arrays and long text |
| `diagnostics` | `rawQr`, `results` | Large, kept for audit and rendering only |
| `versions` | `tests`, `profiles` | Large arrays inside catalog snapshots |

## Queries that need no composite index

- Monthly summaries (`summaries/{YYYY-MM}`) are read by ID: 12 reads per yearly dashboard. The profit of the Tech is worked out from the WOs and the `overheadExpenses` that the device already has.
- `clients` search: prefix range on `nameNormalized` (single-field). Inactive clients for anonymisation: from the WOs the client already has, by `receivedOn`.
- `cardStatements`: the whole collection (12 documents per card and year, cached), because a payment goes to the oldest statement with debt. The payments of a statement: `statementPayments.{id} > 0` on `transactions` (single-field).
