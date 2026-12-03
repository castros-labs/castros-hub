# ADR-0001 — Zero-cost platform: Firebase Spark + GitHub Actions

- Status: Accepted
- Date: 2026-11-25

## Context

The ecosystem must run 24/7, from any device, at **0 € per month and without a payment method on any account**. It needs authentication, a synced database with offline support, static hosting, file storage and a few scheduled jobs (quotes, catalog export, notifications).

Since 2024–2026, Cloud Storage for Firebase requires the Blaze plan, and Cloud Functions / Cloud Scheduler (and therefore scheduled functions) need a billing-enabled project. Firestore managed export also needs billing.

## Decision

- **Firebase Spark** for Auth, Cloud Firestore and Hosting (two sites: `castros-hub`, `castros-check`).
- **No Cloud Functions, no Cloud Storage, no managed exports.** All business logic runs on the clients.
- **GitHub Actions on public repositories** as the scheduler and the "server" for the few server-side tasks (quotes, catalog export, generic Web Push, CI/CD).
- **Google Drive API** for files ([ADR-0004](0004-google-drive-file-storage.md)).
- **No billing account is ever linked** (RNF-01). Spark cannot bill: when a quota runs out, the service stops until the reset.

## Consequences

**Positive**

- Zero cost, and no risk of a surprise bill.
- Logic lives in the clients, which matches the offline-first requirement.
- Public CI doubles as portfolio material.

**Negative**

- Atomic multi-document logic must use client batches/transactions, with `FieldValue.increment` for aggregates.
- Scheduled jobs can be delayed or skipped by GitHub, and are disabled after 60 days without activity (keepalive needed).
- Some operations need the owner's local Admin SDK scripts (claims, revocation, restore).
- Free-tier terms can change; quotas are reviewed every quarter.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Firebase Blaze (staying within the free usage) | Requires a credit card; violates the constraint |
| Supabase free tier | Free projects pause after inactivity; weaker offline story for Flutter; two backends to learn |
| Self-hosted (Raspberry Pi) | Not 24/7-reliable without maintenance; exposes the home network |
| Vercel Hobby serverless | Considered for quotes, but discarded to keep a single cloud vendor plus GitHub |
