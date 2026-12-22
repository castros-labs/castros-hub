# ADR-0014 — Keyless Hosting deploys with Workload Identity Federation

- Status: Accepted
- Date: 2026-12-22

## Context

[ADR-0006](0006-least-privilege-automation.md) gives CI a service account with only the *Firebase Hosting Admin* role. The plan was to store its JSON key as a GitHub secret. The organisation policy `iam.disableServiceAccountKeyCreation` blocks creating such keys, and a key in GitHub is a long-lived credential that has to be rotated.

ADR-0006 rejected Workload Identity Federation (WIF) as a replacement for the **bot user**, because Firestore IAM cannot be scoped per collection. That reason does not apply to Hosting, which has its own role.

## Decision

- `deploy.yml` signs in with the job's GitHub OIDC token and impersonates `hosting-deployer` in the target project. No JSON key exists, and the organisation policy stays on.
- Each project has its own pool `github` and provider `castros-hub`. The provider accepts only tokens from the castros-hub repository **id**, the `main` branch and the matching GitHub environment (`dev` or `production`), so prod still needs the owner's approval.
- The role stays *Firebase Hosting Admin* only. The bot user of ADR-0006 does not change.
- Setup: [RB-11](../06-operations/runbooks.md#rb-11--set-up-keyless-hosting-deploys-once-per-project).

## Consequences

Positive:

- No Hosting secret to leak or rotate.
- A token from a fork, a pull request, another branch or another repository is refused by Google Cloud.

Negative:

- One more third-party action (`google-github-actions/auth`, pinned by SHA).
- The credentials last only minutes, so the sign-in must come right before the deploy.
- The setup lives in Google Cloud, outside the repository; RB-11 is its record.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Lift the policy, create two keys, restore the policy | Two long-lived keys to store and rotate, and a security control switched off to get them |
| Direct WIF, without a service account | Would drop one step, but impersonation keeps the service account named in ADR-0006: one identity to audit and disable |
| The owner deploys Hosting from the PC | Loses the automatic dev deploy and the approval trail |
