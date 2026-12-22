# ADR-0012 — Receipts read on the phone, AT fiscal QR first

- Status: Accepted
- Date: 2026-12-21

## Context

The owner wants to scan the receipt while recording an expense in castros-finance, have the amount, date and entity filled in, and keep the receipt in Google Drive (US-FIN-31, R1). Receipts carry personal financial data: what was bought, where and when. [ADR-0001](0001-zero-cost-platform.md) requires 0 €/month. Until now the [roadmap](../07-roadmap.md) listed this only as a future idea.

Since 2021, receipts from certified Portuguese invoicing software carry a **fiscal QR code** (Portaria 195/2020) with the issuer NIF, document type, status, date and gross total in a fixed, machine-readable format.

## Decision

- **Everything runs on the phone, offline**: Google ML Kit's document scanner, barcode scanning and text recognition. They are free and need no account or key. No cloud OCR, no LLM, no third-party service sees the receipt.
- **The AT fiscal QR wins over text**. Text recognition with conservative rules is only the fallback. A field that cannot be read with confidence stays empty.
- **The owner always confirms** with Guardar. Nothing is saved automatically.
- The recognised text is never stored or logged. Only the PDF leaves the phone, to the owner's Drive.
- This **extends the Drive layout of [ADR-0004](0004-google-drive-file-storage.md)** with `Castro's Labs/Finance/Receipts/{year}/{month}/`. Drive and the upload queue therefore move from R2 to **R1**.
- Entities learn the issuer NIFs (`entities/{id}.nifs`), so the next receipt from the same issuer picks the entity on its own. Business NIFs are not personal data of the owner. The owner's own NIF is never stored.
- The Hub only attaches and shows receipts. It does not scan or read them.
- The rules are fixed by the shared vectors in `contracts/test-vectors/finance-receipt.json`.

## Consequences

Positive:

- Pre-fill at 0 € and with no data leaving the phone.
- The QR gives exact values (amount, date, NIF) on most Portuguese receipts.
- A conservative fallback means wrong values are rare: an empty field is safer than a wrong one.

Negative:

- Receipts without a QR (handwritten, foreign, some small shops) depend on text recognition, which misses more often.
- ML Kit needs Google Play services on the phone.
- The scanner screen is not covered by the app's `FLAG_SECURE`.
- Drive integration lands earlier (R1 instead of R2).

## Alternatives considered

- **Cloud OCR or an LLM** (e.g. a free tier of a vision model). Better on messy receipts, but personal financial data would leave the phone, and free tiers change. Rejected; it may be revisited in a new ADR.
- **Text recognition only, without the QR.** Simpler, but less exact on the cases the QR solves perfectly. Rejected.
- **Attach a photo without reading it.** Covers the storage need only. Rejected by the owner, who wants the pre-fill.
