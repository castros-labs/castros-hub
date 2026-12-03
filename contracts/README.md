# Contracts

JSON Schema (draft 2020-12) is the **single source of truth** for every data structure that crosses a boundary between apps or stacks ([RNF-25](../docs/01-requirements/non-functional-requirements.md)). Dart and TypeScript types are **generated** from these files. The CI regenerates them and fails if the committed code differs.

| Schema | Crosses | Produced by | Consumed by |
|---|---|---|---|
| [`common.schema.json`](common.schema.json) | — | — | All schemas (`$defs`: cents, micros, date, month, woNumber, driveFileRef…) |
| [`qr-payload.schema.json`](qr-payload.schema.json) | Device under test → Tech/Hub | Castro's Test (APK, `/check`) | Castro's Tech, Hub (QR import) |
| [`test-catalog.schema.json`](test-catalog.schema.json) | Hub → Firestore → Hosting → Test | Hub (publish) | Exporter job, Castro's Test, `/check`, Castro's Tech (checklists, index resolution) |
| [`bridge-event.schema.json`](bridge-event.schema.json) | Tech → Finance | Castro's Tech | castros-finance, Hub Finance module |
| [`wo-document.schema.json`](wo-document.schema.json) | Tech domain → two PDF renderers | Castro's Tech, Hub Tech module | Flutter `pdf`, `@react-pdf/renderer`. **Client-facing only**: client prices and gift lines, no costs or margins |

`$id` values are stable identifiers (`https://castros-labs.github.io/castros-hub/contracts/…`). They do not need to be served.

## Examples and test vectors

| File | Purpose |
|---|---|
| [`examples/test-catalog.example.json`](examples/test-catalog.example.json) | **Seed catalog v1**: the 35 MVP tests and checklists agreed in Phase 5 and 9 profiles. Embedded in the APK as the baseline catalog |
| [`examples/qr-payload.example.json`](examples/qr-payload.example.json) | Decoded report (Android, profile `PHONE`, mode Completo, touch and proximity failing) |
| [`examples/qr-payload.example.txt`](examples/qr-payload.example.txt) | The same report as the real QR string (**483 alphanumeric chars, 1 QR**) |
| [`examples/bridge-events.example.json`](examples/bridge-events.example.json) | WO payment and its reversal |
| [`examples/wo-document.*.example.json`](examples/) | Intake receipt (provisional number) and service summary with the pre/post comparison |
| [`test-vectors/qr-codec.json`](test-vectors/qr-codec.json) | Cross-stack codec vectors: canonical JSON + envelopes that **both** Dart and TS decoders must accept |
| [`test-vectors/test-session.json`](test-vectors/test-session.json) | Castro's Test session engine shared by the APK and `/check`: plan by profile and mode (Rápido / Completo / Livre), availability → Não aplicável, re-runs, finishing early, report building, note cleaning, summary verdict. The first session reproduces the `qr-codec.json` payload exactly |
| [`test-vectors/tech-*.json`](test-vectors/) | Repair rules shared by the Tech app and the Hub: quote pricing (degressive margin, overrides, gifts, whole-euro lines, 5 € totals, competitor target by degressive brackets), payment status, cancelled-WO losses, monthly profit, supplier warranty from reception, RMA claims and WO status from parts (`tech-warranty.json`), referral statistics (`tech-referrals.json`), stock average cost (incl. units already expensed), pre/post comparison, warranty dates and alerts |
| [`test-vectors/finance-*.json`](test-vectors/) | Finance rules shared by the Flutter app and the Hub: accounting month, categorisation, Round Up, Desafio, Calculadora, holdings (generated from a reference implementation) |

Run the checks locally:

```bash
pip install jsonschema referencing
python -I contracts/tools/validate.py
```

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
