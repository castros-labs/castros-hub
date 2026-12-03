# ADR-0005 — Offline QR (CT1) as the only channel out of the device under test

- Status: Accepted
- Date: 2026-11-25

## Context

Castro's Test runs on **clients' devices**: untrusted, often without Wi-Fi or a SIM, and they must never receive credentials or private data. The diagnostic report still has to reach the right WO in Castro's Tech.

## Decision

1. Castro's Test has **no authentication, no Firebase SDK and no telemetry**. Its only network use (optional) is reading static files from `castros-check.web.app`: `catalog-latest.json`, `catalog-v{n}.json` and `version.json`. The APK embeds a baseline catalog for first-run offline use.
2. The report travels **only as a QR code** read by the owner with Castro's Tech or the Hub. Format **CT1**: canonical JSON with short keys → raw deflate → CRC-32 → Base45 (QR alphanumeric mode) → header `CT1:p/n:SID:CRC:`. It is split into up to 4 parts above 1200 chars. Measured: a 25-test report fits in **483 characters** (one QR).
3. Results reference tests by **index in an immutable catalog version** (`cv`). Each publication creates a new frozen version that is never deleted.
4. **Optional pairing:** Tech shows a QR with an opaque, single-use, 24-hour token. Test includes it in the report so the import preselects the WO.
   - **Amended on 2026-12-01:** pairing is **mandatory**. The token identifies a *test session* of the WO (several per WO), has no expiry while the session is open, and every session ends in the WO history as imported or cancelled with a reason (a cancellation QR from Test, or a cancellation in Tech). See [seq-diagnostic-qr](../04-flows/seq-diagnostic-qr.md). The token carries no WO number or personal data.
5. On import, the payload is **untrusted input**: header regex, CRC, 4 KB inflate cap, JSON Schema, index bounds, plain-text notes.

## Consequences

**Positive**

- Works fully offline in both directions; nothing private ever touches the client device.
- No write path from the public internet into Firestore.
- Small, testable contract shared by Dart and TS (test vectors).

**Negative**

- **Authenticity cannot be guaranteed.** A public app cannot keep a signing secret, so anyone could forge a report. Accepted: the owner scans reports physically at the bench, and the CRC only protects against corruption.
- Index-based results need the exact catalog version on import (kept forever on Hosting and in Firestore).
- Very large reports need 2–4 QR scans.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Test device uploads to Firestore (anonymous auth) | Opens a public write path; needs network on the client device |
| Bluetooth/Wi-Fi Direct transfer | Pairing friction, permissions on client devices, harder on iOS/web |
| Signed reports (HMAC) | The key would be inside a public APK, so the signature would be pointless |
| Plain JSON in the QR (no compression) | 2–3× larger; multi-QR for normal sessions |
