# Contracts

JSON Schema (draft 2020-12) is the **single source of truth** for every data structure that crosses a boundary between apps or stacks ([RNF-25](../docs/01-requirements/non-functional-requirements.md)). Dart and TypeScript types are **generated** from these files. The CI regenerates them and fails if the committed code differs.

| Schema | Crosses | Produced by | Consumed by |
|---|---|---|---|
| [`common.schema.json`](common.schema.json) | — | — | All schemas (`$defs`: cents, micros, date, month, woNumber, driveFileRef…) |
| [`qr-payload.schema.json`](qr-payload.schema.json) | Device under test → Tech/Hub | Castro's Test (APK, `/check`) | Castro's Tech, Hub (QR import) |
| [`test-catalog.schema.json`](test-catalog.schema.json) | Hub → Firestore → Hosting → Test | Hub (publish) | Exporter job, Castro's Test, `/check`, Castro's Tech (checklists, index resolution) |
| [`bridge-event.schema.json`](bridge-event.schema.json) | Tech → Finance | Castro's Tech | castros-finance, Hub Finance module |
| [`system.schema.json`](system.schema.json) | Hub ↔ apps (through Firestore) | Hub, castros-finance, Castro's Tech | All of them. Cards of the "Hoje" screens (`system/settings.dashboards`) and folders of the owner's Google Drive (`system/settings.driveFolders`) |
| [`finance-setup.schema.json`](finance-setup.schema.json) | castros-finance ↔ Hub Finance module (through Firestore) | Both | Both. Settings, accounts, payment methods, categories, portfolios. `createdAt` and `updatedAt` are left out: the repositories write them |
| [`finance-ledger.schema.json`](finance-ledger.schema.json) | castros-finance ↔ Hub Finance module (through Firestore) | Both, only through their Ledger Writer | Both. Transactions, monthly summaries, credit card statements, entities, categorisation rules |
| [`tech-setup.schema.json`](tech-setup.schema.json) | Castro's Tech ↔ Hub Tech module (through Firestore) | Both | Both. Settings (with what the PDFs say about the owner), clients with who recommended them, devices with their unlock code. `createdAt` and `updatedAt` are left out: the repositories write them |
| [`tech-work-order.schema.json`](tech-work-order.schema.json) | Castro's Tech ↔ Hub Tech module (through Firestore) | Both | Both. Work orders with their quote, their payments, their parts, what was sent back to suppliers and the counter that numbers them |
| [`tech-files.schema.json`](tech-files.schema.json) | Castro's Tech ↔ Hub Tech module (through Firestore) | Both | Both. Photos and PDFs of a work order, and the invoices of the suppliers: what they are, what they belong to and where they are in the owner's Google Drive |
| [`tech-claims.schema.json`](tech-claims.schema.json) | Castro's Tech ↔ Hub Tech module (through Firestore) | Both | Both. Claims to the suppliers about a part (RMA): steps, shipment, refunds, replacement and videos. Internal only |
| [`tech-stock.schema.json`](tech-stock.schema.json) | Castro's Tech ↔ Hub Tech module (through Firestore) | Both | Both. Parts at home with their average cost, and the movements that explain them, which are only created. Internal only |
| [`tech-overhead.schema.json`](tech-overhead.schema.json) | Castro's Tech ↔ Hub Tech module (through Firestore) | Both | Both. Consumables and tools, which belong to no repair. Their invoices are in `tech-files`. Internal only |
| [`tech-price-book.schema.json`](tech-price-book.schema.json) | Castro's Tech ↔ Hub Tech module (through Firestore) | Both | Both. Parts already quoted, with their last cost and the service price in each reference shop, and the history of those prices. Internal only |
| [`wo-document.schema.json`](wo-document.schema.json) | Tech domain → two PDF renderers | Castro's Tech, Hub Tech module | Flutter `pdf`, `@react-pdf/renderer`. **Client-facing only**: client prices and gift lines, no costs or margins |
| [`site-content.schema.json`](site-content.schema.json) | Hub → public Firestore → site build | Hub Site module (publish) | castros-site (build) |
| [`lead.schema.json`](lead.schema.json) | Site visitor → Tech/Hub | castros-site (quote form) | Castro's Tech, Hub. **Untrusted input** |
| [`site-message.schema.json`](site-message.schema.json) | Site visitor → Hub | castros-site (contact page) | Hub Site module. **Untrusted input** |
| [`review.schema.json`](review.schema.json) | Tech → client → Hub | Castro's Tech (`$defs/reviewInvite`), castros-site (review form) | castros-site, Hub (moderation). **Untrusted input** |
| [`public-tracking.schema.json`](public-tracking.schema.json) | Tech/Hub → site visitor | Castro's Tech, Hub | castros-site (tracking page). **Client-facing only**: no name, fault or price |

`$id` values are stable identifiers (`https://castros-labs.github.io/castros-hub/contracts/…`). They do not need to be served.

## Examples and test vectors

| File | Purpose |
|---|---|
| [`examples/test-catalog.example.json`](examples/test-catalog.example.json) | **Seed catalog v1**: the 35 MVP tests and checklists agreed in Phase 5 and 9 profiles. Embedded in the APK as the baseline catalog |
| [`examples/qr-payload.example.json`](examples/qr-payload.example.json) | Decoded report (Android, profile `PHONE`, mode Completo, touch and proximity failing) |
| [`examples/qr-payload.example.txt`](examples/qr-payload.example.txt) | The same report as the real QR string (**483 alphanumeric chars, 1 QR**) |
| [`examples/bridge-events.example.json`](examples/bridge-events.example.json) | WO payment and its reversal |
| [`examples/wo-document.*.example.json`](examples/) | Intake receipt (provisional number) and service summary with the pre/post comparison |
| [`examples/site-content.example.json`](examples/site-content.example.json) | A published version of the site: texts, fictitious prices, one work, two reviews |
| [`examples/lead.example.json`](examples/lead.example.json), [`review`](examples/review.example.json), [`public-tracking`](examples/public-tracking.example.json) | A quote request, a review with its invite, the public state of a repair |
| [`examples/site-message.example.json`](examples/site-message.example.json) | Two messages from the contact page: one to answer by phone, in Portuguese, one by e-mail, in English |
| [`examples/tech-setup.example.json`](examples/tech-setup.example.json) | Tech settings with the default pricing rules, two clients (one recommended the other) and their devices |
| [`examples/tech-work-order.example.json`](examples/tech-work-order.example.json) | Work orders with a provisional and a final number, with an approved quote and its parts, delivered and cancelled, the price book and the counter |
| [`examples/tech-files.example.json`](examples/tech-files.example.json) | A photo already in the Drive, one that waits, two versions of a PDF, and the invoice of each kind of purchase |
| [`examples/tech-claims.example.json`](examples/tech-claims.example.json) | Claims in different steps, with their videos |
| [`examples/tech-stock.example.json`](examples/tech-stock.example.json) | Stock items and their movements |
| [`examples/tech-overhead.example.json`](examples/tech-overhead.example.json) | A consumable and tools, one of them gone |
| [`test-vectors/phone-numbers.json`](test-vectors/phone-numbers.json) | Phone numbers as people write them → E.164, and those that are refused. Shared by Castro's Tech, the Hub and the site |
| [`test-vectors/public-tracking.json`](test-vectors/public-tracking.json) | Normalisation of the WO number and the contact, and the resulting document id. Shared by Castro's Tech, the Hub and the site |
| [`test-vectors/qr-codec.json`](test-vectors/qr-codec.json) | Cross-stack codec vectors: canonical JSON + envelopes that **both** Dart and TS decoders must accept |
| [`test-vectors/test-session.json`](test-vectors/test-session.json) | Castro's Test session engine shared by the APK and `/check`: plan by profile and mode (Rápido / Completo / Livre), availability → Não aplicável, re-runs, finishing early, report building, note cleaning, summary verdict. The first session reproduces the `qr-codec.json` payload exactly |
| [`test-vectors/tech-*.json`](test-vectors/) | Repair rules shared by the Tech app and the Hub: states of a work order, its quotes and its warranty after each delivery (`tech-work-orders.json`), quote pricing (degressive margin, overrides, gifts, whole-euro lines, 5 € totals, competitor target by degressive brackets), payment status, payments with their totals, changes, bridge events and profit (`tech-payments.json`), part purchases with their real cost, shipping, bridge events and new quotes (`tech-part-orders.json`), the PDFs of a repair with their versions and names, the limit of photos, and the invoices of the suppliers with their folders, the parts bought together and what goes to the trash (`tech-documents.json`), cancelled-WO losses, the parts of a cancelled WO with their destinations, returns, refunds and reopening (`tech-cancelled-parts.json`), monthly and yearly profit, and the month against the same day of the previous one (`tech-profit.json`), consumables and tools with their bridge events (`tech-overhead.json`), supplier warranty from reception, RMA claims and WO status from parts (`tech-warranty.json`), referral statistics and their summary of the month (`tech-referrals.json`), stock average cost (`tech-stock.json`, incl. units already expensed, lots, annulments and adding everything up again), pre/post comparison, warranty dates, alerts, their notifications and the counts of "Atenção" (`tech-dates-alerts.json`) |
| [`test-vectors/finance-*.json`](test-vectors/) | Finance rules shared by the Flutter app and the Hub: accounting month, effects of each transaction on balances and totals (`finance-effects.json`), dues, status and payments of card statements (`finance-card-statements.json`), what an event of the bridge becomes (`finance-bridge.json`), part of a third party (`finance-third-party-share.json`), months of a recurring transaction (`finance-recurring.json`), the month against the same day of the previous one (`finance-month-comparison.json`), categorisation, Round Up, Desafio, Calculadora, holdings, receipt reading (AT fiscal QR, text fallback, NIF check digit) (generated from a reference implementation) |

## Seed documents

`seed/*.json` holds documents that both clients create exactly as they are. Each file names the schema of its items. `validate.py` checks them and the generator writes them as Dart constants; the Hub imports the JSON.

| File | Content |
|---|---|
| [`seed/finance-categories.json`](seed/finance-categories.json) | The 23 categories of the setup wizard (RF-FIN-07). The keys are the document IDs used by the finance vectors |
| [`seed/finance-category-rules.json`](seed/finance-category-rules.json) | The 13 optional starter rules (RF-FIN-21): generic keywords, already normalised |

Run the checks locally:

```bash
pip install -r contracts/tools/requirements.txt   # use a venv: -I ignores the user site-packages
python -I contracts/tools/validate.py
```

## Code generation

The Hub's TypeScript + Zod (`src/contracts/`) and the Dart models of [`castros_contracts`](../packages/castros_contracts/README.md) (`lib/src/generated/`) are generated by [`codegen/`](codegen/) ([ADR-0013](../docs/adr/0013-contract-code-generation.md)). Never edit generated files.

```bash
npm run contracts:gen     # after changing a schema (needs Node 26 and dart on the PATH, or DART=<path to dart>)
npm run contracts:check   # what CI runs: fails if generated code is out of date, missing or extra
```

**Supported subset.** Anything else fails the generator: `type` (a union with `null` included), `properties` + `required` + `additionalProperties: false`, maps (`additionalProperties` schema), `enum`, `const`, `pattern`, `minLength`/`maxLength`, `minimum`/`maximum`, `minItems`/`maxItems`, `uniqueItems`, `maxProperties`, `items`, tuples (`prefixItems` + `items: false`), `$ref` to `$defs` (same or another file), `anyOf`, `if`/`then` on one `const` property (directly or inside `allOf`), `format: date-time`, and annotations.

**Annotations** (ignored by validators):

| Keyword | Effect | Example |
|---|---|---|
| `x-name` | Field name in generated code; JSON keeps the key | `cv` → `catalogVersion` |
| `x-type-name` | Name of the generated type of an inline or `$defs` schema | `QrResult`, `CatalogTest` |
| `x-enum-names` | Names of enum values (required for integer enums and values that are not identifiers) | `["passed", "failed", "skipped", "notApplicable"]` |

**Semantics both stacks share:**

- **Canonical JSON**: keys in the order of `properties`, no whitespace, UTF-8 kept as is, and numbers with an integral value written without a fraction (`3`, never `3.0`). This applies to the CT1 payload and to the catalog checksum, so the order of `properties` is part of the contract: reordering properties changes checksums.
- An optional property present as `null` (`"cy": null`) is kept apart from an absent one (Dart: `Nullable<T>?`).
- `minLength`/`maxLength` count Unicode code points; `pattern` matches anywhere in the string, as in JSON Schema.
- The Dart `LisbonDate` also rejects impossible dates (`2026-02-30`) that the `date` pattern accepts.

## The CT1 QR envelope

```
CT1:<part>/<total>:<sessionId>:<crc32>:<base45 chunk>
```

| Segment | Format | Notes |
|---|---|---|
| `CT1` | literal | Protocol version 1. Unknown prefixes are rejected |
| `<part>/<total>` | `[1-4]/[1-4]` | Multi-part when the Base45 string exceeds **1200 chars** (≈ 800 bytes compressed) |
| `<sessionId>` | `[0-9A-Z]{6}` | Random per session; groups the parts |
| `<crc32>` | `[0-9A-F]{8}` | CRC-32 (IEEE) of the **whole deflated byte stream**. Detects corruption, not forgery |
| `<base45 chunk>` | [RFC 9285](https://www.rfc-editor.org/rfc/rfc9285) alphabet | Slice of `Base45(rawDeflate(canonicalJSON))` |

Every character belongs to the QR **alphanumeric** set (`0-9 A-Z space $ % * + - . / :`), so the code uses the dense alphanumeric mode with error correction **M**.

**Encoding** (Castro's Test and `/check`):

1. Build the payload with keys in schema order and serialise it as **canonical JSON** (UTF-8, no whitespace).
2. Compress with **raw deflate** (no zlib header), level 9.
3. Compute CRC-32 over the compressed bytes.
4. Encode with Base45 and split into chunks of up to 1200 chars.
5. Emit one envelope per chunk.

**Decoding** (Castro's Tech and Hub). Reject at the first failure:

1. Check the header regex `^CT1:([1-4])/([1-4]):([0-9A-Z]{6}):([0-9A-F]{8}):(.+)$`. All parts must have the same `total`, `sessionId` and `crc32`.
2. Wait until all parts are collected (the UI shows "2/3 lidos").
3. Concatenate the chunks in part order and decode Base45.
4. Check the CRC-32.
5. Inflate with a limit of **4096 bytes** (protects against decompression bombs).
6. Parse the JSON and validate it against `qr-payload.schema.json`.
7. Load `catalog-v{cv}` (from Firestore `testCatalog/published/versions/{cv}`). Every index must be `< tests.length` and unique.
8. Sanitise the notes: strip control characters, never render them as HTML.

**Measured size:** 25 results, 2 notes and battery data come to 484 JSON bytes, 306 deflated bytes and **483 QR chars** (single code). A stress case of 60 results with 15 notes stays below 700 chars.
