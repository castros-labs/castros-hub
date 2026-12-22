# 07 — Roadmap

> A personal project with **no deadlines**: work happens whenever there is time. The releases below only set an **order of scope**, from MVP to the complete version. There are no dates or effort estimates.

## Release order

```mermaid
flowchart LR
  R0["R0 · Fundação"] --> R1["R1 · Finance MVP"]
  R1 --> R2["R2 · Tech MVP"]
  R2 --> R3["R3 · Test MVP"]
  R3 --> R4["R4 · Património"]
  R4 --> R5["R5 · Completo"]
  R5 --> R6["R6 · Opcional"]
  R6 --> T["Grande teste final"]
  T -.-> F["Ideias futuras<br/>(agentes de IA)"]
```

| Release | Goal | Usable when |
|---|---|---|
| **R0 — Fundação** | Org, CI, Firebase dev/prod, rules, contracts pipeline, shared Dart packages, Hub shell with auth and idle lock | The owner logs in on the Hub and on an empty Flutter app |
| **R1 — Finance MVP** | Replace the finance spreadsheet for day-to-day use, receipts scanned into Drive | A full month is recorded only in the app and closes with the same figures as the spreadsheet |
| **R2 — Tech MVP** | Replace the repairs spreadsheet | Real repairs run end-to-end: intake → quote with margins → payment → bridge confirmed in Finance → summary PDF in Drive |
| **R3 — Test MVP** | Android diagnostics + QR into WOs | A phone is tested before and after a repair, offline, and the comparison appears in the WO and the PDF |
| **R4 — Património** | Investments, quotes, CA, PPR, Desafio, Calculadora, warranties, vehicles, alerts | Net worth tracked monthly against the annual goal |
| **R5 — Completo** | `/check` web, stock, full dashboards, GDPR, encrypted automatic backups, Web Push, iOS PWA polish | Everything in the specification is available |
| **R6 — Opcional** | SideStore iOS build, post-MVP tests (GPS, SIM, magnetometer, barometer), per-category budgets | — |
| **T — Grande teste final** | Test everything at once: shared vectors, Gherkin scenarios, rules tests in the Emulator Suite (RNF-12), CSP, PDF snapshots, end-to-end flows, domain coverage (RNF-23) | Everything passes and every "Usable when" above is checked. Only then does real data enter |

## Development approach

Decided on 2026-12-21.

- The releases are built **in order, as fast as possible**, one slice (a few RFs) per Claude Code session: plan mode → implement until it builds and opens → commit + PR reviewed by the owner → clear the context.
- **No automated tests during the slices.** Code must build and pass the analyzers (`flutter analyze`, `tsc`, lint). All tests, the ones the NFRs require included, are written and run in the **Grande teste final** after R6.
- The "Usable when" column becomes the acceptance checklist of the final test.
- **No real data** (personal finances, clients, devices) in any environment until the final test passes. Development uses the seed data from the docs.

## Scope per release

### R0 — Fundação

- GitHub org `castros-labs`, repos, rulesets, environments, Dependabot, CodeQL, secret scanning ([environments checklist](06-operations/environments.md#prerequisites-r0-checklist))
- Firebase `castros-labs-dev` / `castros-labs-prod`, rules + indexes from this repo (the rules test suite and the CSP validation run in the final test)
- Contracts pipeline: JSON Schema → TS + Zod and Dart models, CI diff check (RNF-25)
- Shared Dart packages in `castros-hub/packages` ([ADR-0011](adr/0011-shared-dart-packages.md)): `castros_contracts` (generated models, `Money`, CT1 codec; used by finance, tech and test) and `castros_core` (Firebase init, sign-in + owner gate, biometric lock, `FLAG_SECURE`, theme; used by finance and tech; the Drive uploader and queue join it in R1)
- Hub shell (RF-HUB-01…10), Flutter app skeleton for finance and tech on top of `castros_core` (flavors, Riverpod, go_router, boundary lint)
- Admin scripts: `set-owner-claim`, `revoke-sessions`

### R1 — Finance MVP

- Onboarding (accounts, opening balances, payment methods, 23 categories), all transaction types, third parties, recurring pending items
- Quick add ≤ 3 taps, categorisation engine with learning, credit cards (day-16 rule), Round Up
- **Receipt scan**: scan while adding an expense, amount, date and entity read on the phone from the AT fiscal QR or the text, PDF to `Finance/Receipts/{year}/{month}/` ([ADR-0012](adr/0012-on-device-receipt-reading.md)). Brings Google Drive (`drive.file`) and the upload queue into R1
- **Entidades** page in the Hub with the editable **ficha do comerciante** (name, NIFs, rename, merge): one name per company, the NIF as identity
- Monthly summaries + Hub dashboard v1, audit log, manual backup + verify
- **"Hoje" screens**: Hub landing page and Finance home with the common rules ([08-daily-dashboards](08-daily-dashboards.md)); they grow with each module

### R2 — Tech MVP

- Clients and devices (with "quem recomendou" and the referrer ranking, device unlock code), WO lifecycle (8 states incl. Aguarda Reparação + Concluída/cancelled + Em Garantia), provisional → final numbering
- Tech **"Hoje"** screen; part order tracking; suppliers with warranty terms; supplier claims (RMA) with video, tracking and shipping refunds
- **Quote window**: client prices from part costs with the degressive internal margin (whole euros), manual margins and profiles, gift lines, labour 20 € by default, totals in multiples of 5 € adjusted towards a bracketed target below the cheapest reference shop
- **Price book** fed by every quote, with reference-shop prices and history
- Cancelled WOs: keep parts in inventory or return them to the supplier, with the loss and return bridge events
- Parts, payments, bridge producer + Finance inbox, consumables & tools tab
- Drive folders for WOs, photos, intake and service-summary PDFs (client prices only); Drive and the upload queue already exist from R1
- Tech dashboard v1 and alerts

### R3 — Test MVP

- Hub Test module + catalog publishing job
- Castro's Test APK (seed catalog, 25 Android runners, CT1 QR), pairing QR, QR import in Tech and Hub, pre/post comparison, manual checklists

### R4 — Património

- Portfolios, trades, holdings, quotes job; Certificados de Aforro; PPR; Desafio; Calculadora
- Warranties (Drive invoices), vehicles and deadlines, notification schedule and Android local alerts, net-worth snapshots

### R5 — Completo

- `/check` web (iOS and laptops), stock, full dashboards, GDPR anonymisation, automatic and encrypted backups, generic Web Push, iOS PWA polish, WCAG audit

### R6 — Opcional

- SideStore build, post-MVP tests, per-category budgets

### T — Grande teste final

- Shared vectors wired into the Dart and TypeScript suites; Gherkin scenarios of every repo; rules tests (allow and deny) in the Emulator Suite; CSP; PDF golden snapshots; Playwright smoke tests on the Hub; integration tests of the APK on an emulator
- Fix what fails, then start using the apps with real data

## Future ideas — AI agents (exploration)

To explore after the core is stable. Every option must respect the **0 € constraint** and the privacy rules (no client or financial data sent to a third party without an explicit decision, recorded in an ADR).

| Area | Idea | Notes for the exploration |
|---|---|---|
| **Finance** | Beyond the R1 receipt scan: suggest the category or "Tem garantia" from the receipt lines, or read receipts without a QR better | Only if it stays on the phone or a free tier fits the privacy rules, recorded in a new ADR (see [ADR-0012](adr/0012-on-device-receipt-reading.md)). The owner always confirms before saving |
| **Tech** | An **agent you message** to open WOs ("abre uma WO para o portátil do cliente A, ecrã partido") and check statuses ("em que estado está a WO-0042?", "que peças estão por chegar?") | Same use cases as the app (create WO, change status, list), every write confirmed by the owner. Channel (in-app chat or a messaging bot) and model to be chosen for 0 € and data minimisation |
