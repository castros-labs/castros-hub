# Firestore Security Rules

> Source: [`firebase/firestore.rules`](../../firebase/firestore.rules) (draft, spec phase). Rules are deployed only by CI after `rules-test` passes.

## Identities

| Identity | How it is recognised in rules | How it is created |
|---|---|---|
| **owner** | `token.owner == true` **and** `sign_in_provider == 'google.com'` | Local script `set-owner-claim` (Admin SDK, owner's PC only), run once |
| **bot** | `token.role == 'bot'` **and** `sign_in_provider == 'password'` | Firebase console: an email/password user with a 64-char random password (GitHub Secret), plus a claim set by the same local script |
| anyone else | — | Denied everywhere (explicit default deny at the end) |

Custom claims can only be set through the Admin SDK, which never runs in CI ([ADR-0006](../adr/0006-least-privilege-automation.md)). The owner UID therefore never needs to be hard-coded in a public repo.

> **Important limitation.** Rules decide by *user*, not by *app*. castros-finance and Castro's Tech both sign in as the owner, so the rules **cannot** stop Tech code from reading `finance/`. The Finance ↔ Tech separation is enforced by data layout and the domain-boundary lint in CI ([ADR-0003](../adr/0003-single-project-logical-isolation.md)).

## Access matrix

| Path | owner | bot | anonymous |
|---|---|---|---|
| `system/*` | read, write | — | — |
| `finance/main` and `finance/main/**` | read, write (transactions validated) | — | — |
| `finance/market` | read, write (only `activeTickers`, ≤ 50) | **read** | — |
| `finance/market/quotes/{ticker}` | read, delete | **create/update** (validated; ticker must be in `activeTickers`) | — |
| `tech/main` and `tech/main/**` | read, write (WO numbering and counter validated) | — | — |
| `testCatalog/draft/**` | read, write | — | — |
| `testCatalog/stats/months/{YYYY-MM}` | read, write (month ID validated) | — | — |
| `testCatalog/published` | read, create (v1), update (+1 only) | **read** | — |
| `testCatalog/published/versions/{n}` | read, create (n = latest) | **read** | — |
| `bridge/main/events/{id}` | read, create (pending), update (immutable once decided) | — | — |
| `notifications/main/schedule/{id}` | read, write (validated, no free text) | **read** + update `lastNotified` only | — |
| `notifications/main/pushSubscriptions/{id}` | read, write | **read** + update `invalidAt` only | — |
| `audit/main/entries/{id}` | read, create (validated) | — | — |
| anything else | — | — | — |

Nobody can update or delete `testCatalog/published/versions/*`, `bridge/main/events/*` or `audit/main/entries/*` (not even the owner).

## Validations implemented

| Area | Rule |
|---|---|
| **Transactions** | Required keys; `type`, `status` (`confirmed`/`pending`/`skipped`) and `categorySource` enums; `direction` required for `investment`/`settlement`; `transactionDate` `YYYY-MM-DD`; `accountingMonth` `YYYY-MM`; `amountCents` int > 0; `description` 1–120 chars; transfer requires a different `toAccountId`; `thirdParty.sharePct` 1–100; `roundUp` only on expenses; `notes` ≤ 1000 |
| **WO numbering** | A WO is created with `woNumber == null` and `numberStatus == 'provisional'`, **or** with a final number. A final number (`^WO-[0-9]{4,}$`) can only be written in the same transaction that moves `counters/workOrders.next` from the number (`get`) to number + 1 (`getAfter`). If the counter does not exist yet, the same transaction may create it at number + 1, with any start value. Known limit: two WOs with the same number inside one single commit are not detected. Once final, the number cannot change |
| **Counter** | `next` can only grow by exactly 1, and the counter cannot be deleted |
| **Photos per WO** | `photoCount` between 0 and 20 |
| **Catalog publishing** | Version `n` can only be created in the same transaction that moves `published.latestVersion` to `n` (`getAfter` / `existsAfter`). The version is immutable afterwards. `checksum` is a 64-char hex string. At most 128 tests |
| **Bridge** | Deterministic ID regex; the body's `eventId` equals the doc ID; enums; `amountCents` > 0; `fundingKey` format; reversal requires `reversesEventId` and the `-rev-k` suffix; once `confirmed` or `dismissed`, the status and the money fields are frozen; no deletes |
| **Quotes (bot)** | Exact key set; `ticker` = doc ID and present in `finance/market.activeTickers`; `priceMicros` int > 0; `currency` 3 letters; `source` enum; `fetchedAt == request.time` |
| **Schedule** | Exact key set (no text fields); `module` enum; `kind` ≤ 32 chars; ≤ 5 offsets. The bot may only write `lastNotified` with `at == request.time` |
| **Audit** | Exact key set; `at == request.time`; `app` and `action` enums; `targetPath` ≤ 300; `summary` ≤ 200 |

## Testing strategy (`tests/rules/`, emulator)

Each row in the access matrix gets at least one **allow** and one **deny** test, for each of the three identities (owner, bot, anonymous), plus a "Google account without the claim" identity. Critical cases:

1. A bot write to `finance/main/accounts/x` is denied, and so is a bot read of `finance/main/transactions/x`.
2. A bot write of a quote for a ticker missing from `activeTickers` is denied.
3. Two concurrent final WO numbers: the second transaction fails because the counter has already moved.
4. Updating `amountCents` on a `confirmed` bridge event is denied; deleting any event is denied.
5. Updating `testCatalog/published/versions/3` is denied; creating `versions/5` while `latestVersion` stays 3 is denied.
6. The bot changing `module` on a schedule item is denied.
7. Updating or deleting an audit entry is denied for the owner.

## Deployment

- `firebase deploy --only firestore:rules,firestore:indexes --project dev` on every merge, then the same with `--project prod` after the job passes. See [CI/CD](../06-operations/ci-cd.md).
- Rules are never edited in the console; drift is detected with `firebase firestore:rules:get` in the weekly maintenance job.
