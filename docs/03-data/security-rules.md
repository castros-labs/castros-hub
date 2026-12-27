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
| `finance/main/writes/{id}` | read, create (receipt of a batch) | — | — |
| `finance/market` | read, write (only `activeTickers`, ≤ 50) | **read** | — |
| `finance/market/quotes/{ticker}` | read, delete | **create/update** (validated; ticker must be in `activeTickers`) | — |
| `tech/main` and `tech/main/**` | read, write (WO numbering and counter validated) | — | — |
| `tech/main/stockMovements/{id}` | read, create. Never changed or deleted: a batch sent twice is refused whole, so a quantity is not counted twice | — | — |
| `testCatalog/draft/**` | read, write | — | — |
| `testCatalog/stats/months/{YYYY-MM}` | read, write (month ID validated) | — | — |
| `testCatalog/published` | read, create (v1), update (+1 only) | **read** | — |
| `testCatalog/published/versions/{n}` | read, create (n = latest) | **read** | — |
| `bridge/main/events/{id}` | read, create (pending), update (immutable once decided) | — | — |
| `notifications/main/schedule/{id}` | read, write (validated, no free text) | **read** + update `lastNotified` only | — |
| `notifications/main/pushSubscriptions/{id}` | read, write | **read** + update `invalidAt` only | — |
| `audit/main/entries/{id}` | read, create (validated) | — | — |
| anything else | — | — | — |

Nobody can delete `testCatalog/published/versions/*`, `bridge/main/events/*`, `audit/main/entries/*` or `finance/main/writes/*` (not even the owner). Versions, audit entries and write receipts cannot be updated either. An audit entry only accepts the actions listed in the rules, so a client with a new action waits for the rules to be deployed (RB-10).

## Validations implemented

| Area | Rule |
|---|---|
| **Transactions** | Required keys; `type`, `status` (`confirmed`/`pending`/`skipped`) and `categorySource` enums; `direction` required for `investment`/`settlement`; `transactionDate` `YYYY-MM-DD`; `accountingMonth` `YYYY-MM`; `amountCents` int > 0; `description` 1–120 chars; transfer requires a different `toAccountId`; `thirdParty.sharePct` 1–100; `roundUp` only on expenses; `notes` ≤ 1000. An update that moves balances needs a new `version` whose `after` is the version on the server ([why](firestore-schema.md#financemaintransactionstxid)); the rest can change without one |
| **Write receipts** | Exact key set (`at`); `at == request.time`; create only. A batch that the SDK sends twice is refused as a whole ([why](firestore-schema.md#financemainwriteswriteid)). The rules do not check that a batch brings its receipt: that is up to each client |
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
8. The same finance batch (transaction, balances, summary, statement and receipt) sent twice: the second one is denied and every total counts it once.
9. Two changes of the same transaction made from the same version: the second one is denied with its balances, and so is a third one made after it. Notes, receipt and entity name are allowed without a version.

## Deployment

- `firebase deploy --only firestore:rules,firestore:indexes --project dev` on every merge, then the same with `--project prod` after the job passes. See [CI/CD](../06-operations/ci-cd.md).
- Rules are never edited in the console; drift is detected with `firebase firestore:rules:get` in the weekly maintenance job.

## Public project

> Source: [`firebase/public/firestore.rules`](../../firebase/public/firestore.rules). A different Firebase project with its own rules ([ADR-0015](../adr/0015-public-site-separate-project.md)). The `owner` claim must also be set there. The bot does not exist in it.

| Path | owner | visitor (no account) |
|---|---|---|
| `site/draft`, `site/settings` | read, write | — |
| `site/published` | create (v1), update (+1 only) | get |
| `site/published/versions/{n}` | create (n = latest), list, delete (older than latest) | get |
| `gallery/{imageId}` | read, write (≤ 200 KB) | get, only when `published` |
| `messages/{messageId}` | read, delete, update `status` only | **create** (messages open, exact fields, counted in the same batch, ≤ 50 a day) |
| `messageLimits/{day}` | read, delete | `+1` for today, only together with a new message |
| `leads/{leadId}` | read, delete, update `status` only | **create** (forms open, exact fields, counted in the same batch, ≤ 50 a day) |
| `leadLimits/{day}` | read, delete | `+1` for today, only together with a new lead |
| `reviewInvites/{token}` | create, list, delete | get by token |
| `reviews/{token}` | read, delete, update `status` and `removalReason` only | **create** once, with a valid invite (forms open) |
| `publicTracking/{sha256}` | write, list, delete | get by hash |
| `siteStats/{day}` | read, delete | `+1` for today, one page and one source, ≤ 2000 a day |
| anything else | — | — |

- **No lists for visitors, anywhere.** A visitor needs the exact id: a published version, a hash or a token.
- **`site/settings.formsOpen`** missing or false refuses every request and review, whatever the page shows. **`messagesOpen`** does the same for the contact page, and neither switch affects the other.
- **Nobody edits what a client wrote**, not even the owner. Moderation changes the state only, and removal needs one of four reasons: `spam`, `insult`, `personalData`, `clientRequest`.
- **What rules cannot do:** limit by IP address or detect a person. The daily caps bound the damage, and the project is isolated so that nothing else stops ([T18](../05-security.md#2-threats-and-controls)).
- Deployment: by the owner, like the private rules ([RB-10](../06-operations/runbooks.md#rb-10--deploy-firestore-rules-and-indexes)).
