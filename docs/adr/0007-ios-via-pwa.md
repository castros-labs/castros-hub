# ADR-0007 — iOS through the Hub PWA (no paid Apple program)

- Status: Accepted
- Date: 2026-11-25

## Context

The owner uses Android today and plans to move to iPhone, **without a Mac** and **without paying** for the Apple Developer Program. Without that program, native apps can only be installed via Xcode with a free Apple ID. Such apps expire after 7 days, and the limit is 3 apps per device. TestFlight and the App Store require the paid program.

## Decision

1. **The Hub is the official iOS client.** It is a mobile-first, installable PWA covering the Finance and Tech modules, with Firestore persistent cache (offline) and a manual upload queue.
2. **Notifications on iOS** use Web Push (iOS 16.4+, PWA installed on the home screen, permission requested on a user gesture). The text is generic ([ADR-0006](0006-least-privilege-automation.md)).
3. **Diagnostics on iPhones and iPads** (including clients' devices) use the `/check` web app, which produces the same CT1 QR.
4. **Optional (R6):** a GitHub Actions macOS runner builds an unsigned `.ipa` of the Flutter apps for **SideStore** (re-signed on the device with a free Apple ID, auto-refreshed every 7 days, max 3 apps). Not part of the MVP.

## Consequences

**Positive**

- 0 €, no Mac, no 7-day expiry for the main iOS experience.
- One web codebase serves desktop and iPhone.

**Negative**

- Safari limits: no Background Sync (manual "Enviar pendentes"), no scheduled local notifications, storage eviction risk for non-installed sites (mitigated by installing the PWA).
- `/check` cannot test vibration, NFC, Bluetooth or the battery on iOS.
- The Flutter apps' native features (biometric lock, `FLAG_SECURE`) do not exist in the PWA. The idle lock and the device passcode cover that.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Apple Developer Program (99 USD/year) | Violates the 0 € constraint |
| Xcode sideload every 7 days | Needs a Mac and manual work |
| Flutter Web build of the apps | Duplicates the Hub; weaker than the React PWA for this use |
