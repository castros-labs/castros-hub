# ADR-0003 — Single Firebase project with logical Finance/Tech isolation and a bridge

- Status: Accepted
- Date: 2026-11-25

## Context

Personal finance and the repair hobby must never mix their transactions or reports. Yet real money flows between them: WO payments land in personal accounts, and parts are bought with personal cards. Two options were studied: one Firebase project or two.

Firestore Security Rules authorise by **user identity**, not by **calling app**. All apps sign in as the same Google account, so rules cannot stop the Tech app from reading `finance/`.

## Decision

1. **One Firebase project** (`castros-labs-prod`) with root collections per domain: `finance/`, `tech/`, `testCatalog/`, plus `bridge/`, `notifications/`, `audit/`, `system/`.
2. **Logical isolation**, enforced by:
   - the data layout (no shared collections between Finance and Tech);
   - the **CI boundary lint**: `eslint-plugin-boundaries` in the Hub and `import_lint` in Flutter. Finance code cannot import Tech code and vice versa (RNF-24);
   - code review, with the boundary rules documented in the [C4 L3](../02-architecture/c4-components-hub.md).
3. A **bridge** (`bridge/main/events`) is the only crossing point. Tech produces idempotent events with an opaque `fundingKey`. Finance maps the key to an account and confirms with one tap into the neutral category "Castro's Tech". Corrections are reversal events, never deletes.
4. Bridge-originated transactions affect **balances and net worth**, but are **excluded** from income/expense and the savings rate. The hobby's P&L lives only in Tech.

## Consequences

**Positive**

- One Hub, one OAuth client, one Drive authorisation, simpler operations.
- The Test catalog is shared by Hub and Tech without duplication.
- Correct personal balances without double typing.

**Negative**

- Isolation is a **convention verified by CI**, not a security boundary. A bug in Tech code could technically read finance data. This is accepted: there is only one owner, and the risk being managed is mixed data, not an attacker.
- Spark quotas are shared, mitigated by the static catalog on Hosting and the read budgets in [quotas](../06-operations/quotas.md).

## Alternatives considered

| Alternative | Why not |
|---|---|
| Two Firebase projects (finance, tech) | Real isolation and separate quotas, but the Hub needs two Firebase apps and two OAuth clients, `drive.file` access is split, and the Test catalog has to be duplicated |
| A dedicated Tech identity (email/password, `role: tech`) | Rule-enforced isolation, but a second login, extra friction and two identities to secure |
| No bridge (fully manual double entry) | Error-prone; the owner chose 1-tap confirmation |
