# ADR-0006 — Least-privilege automation: bot user + Hosting-only service account

- Status: Accepted
- Date: 2026-11-25

## Context

Scheduled jobs on GitHub Actions (public repositories) must write quotes, read the published catalog, send generic notifications and deploy Hosting. The usual approach, an Admin SDK service-account key in GitHub Secrets, would **bypass every security rule**. In a single project, it would expose all personal financial data if it ever leaked, for example through a compromised third-party action.

## Decision

1. **No Admin SDK credentials in CI, ever.**
2. A Firebase **bot user** (email/password, custom claim `role: bot`) signs in with the client SDK. **Rules restrict it** to:
   - read `finance/market` (a list of public tickers, no quantities);
   - create/update `finance/market/quotes/{ticker}` with validated fields;
   - read `testCatalog/published/**`;
   - read `notifications/main/schedule/*` and `pushSubscriptions/*`, and update only `lastNotified` / `invalidAt`.
3. A **service account with only the *Firebase Hosting Admin* role** deploys Hosting. It has no Firestore access.
4. Supply-chain hygiene: actions **pinned by commit SHA**, no `pull_request_target`, secrets in GitHub **environments** (`production` requires the owner's approval for deploys), Dependabot for actions.
5. Admin-only operations (owner claim, session revocation, restore) are **local scripts** on the owner's PC with short-lived keys, deleted after use.

## Consequences

**Positive**

- A leaked CI secret exposes, at worst, public prices, the test catalog and notification metadata, never balances, transactions or client data.
- Every bot permission is covered by rules tests.

**Negative**

- Jobs use the Firebase **client** SDK (or REST) instead of Admin. Rules must allow exactly what each job needs.
- Web Push texts must be generic, because the bot cannot read the underlying data (accepted in Phase 6).
- Restore needs a local admin script.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Admin SDK key in GitHub Secrets | Bypasses rules; one leak exposes everything |
| Workload Identity Federation (GitHub OIDC → GCP SA) | No stored key, but the SA would still need broad Firestore IAM, and Firestore IAM cannot be scoped per collection |
| Hub-only automation (no CI jobs) | Quotes and notifications would only update when the Hub is open |
