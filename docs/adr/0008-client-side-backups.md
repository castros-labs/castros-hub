# ADR-0008 — Client-side encrypted backups to Google Drive

- Status: Accepted
- Date: 2026-11-25

## Context

Firestore managed export/import needs billing and a Cloud Storage bucket, neither of which is available on Spark. The CI bot is deliberately forbidden from reading `finance/` and `tech/` ([ADR-0006](0006-least-privilege-automation.md)), so it cannot back them up either.

## Decision

1. The **Hub** performs backups with the **owner identity**, in a Web Worker. It exports every owner collection to typed JSON, gzips it, optionally encrypts it with AES-GCM-256 (PBKDF2-SHA256, 600 000 iterations, passphrase never stored) and uploads it to `Drive / Castro's Labs / Backups/`.
2. **Trigger:** automatic when the Hub opens and the last backup is older than 7 days, plus "Backup agora".
3. **Retention:** 8 weekly + 12 monthly.
4. **Verification** in the Hub (dry run, no writes). **Restore** with a local Admin SDK script into an **empty** project only: rules intentionally forbid re-creating immutable history (audit, confirmed bridge events, catalog versions) through the client SDK.
5. **Quarterly restore drill** into `castros-labs-dev` (RB-05).

## Consequences

**Positive**

- 0 €, off-platform copy (Drive), optional end-to-end encryption under the owner's control.
- Tested regularly.

**Negative**

- Backups depend on the Hub being opened at least once a week. RPO is ≤ 7 days, partly offset by each device's offline cache.
- Losing the passphrase makes encrypted backups unrecoverable (explicit warning in the UI).
- A full export costs reads (~3 000 docs per year of data, under 10% of a daily quota).

## Alternatives considered

| Alternative | Why not |
|---|---|
| `gcloud firestore export` | Requires billing + bucket |
| Bot-driven backup in GitHub Actions | The bot would need read access to all personal data, defeating ADR-0006 |
| Backups committed to a private repo | Personal data in Git history; still needs a privileged reader |
