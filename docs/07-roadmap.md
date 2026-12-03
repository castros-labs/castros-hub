# 07 — Roadmap

> A personal project with **no deadlines**: work happens whenever there is time. The releases below only set an **order of scope**, from MVP to the complete version. Each release is usable on its own. There are no dates or effort estimates.

## Release order

```mermaid
flowchart LR
  R0["R0 · Fundação"] --> R1["R1 · Finance MVP"]
  R1 --> R2["R2 · Tech MVP"]
  R2 --> R3["R3 · Test MVP"]
  R3 --> R4["R4 · Património"]
  R4 --> R5["R5 · Completo"]
  R5 --> R6["R6 · Opcional"]
  R6 -.-> F["Ideias futuras<br/>(agentes de IA)"]
```

| Release | Goal | Usable when |
|---|---|---|
| **R0 — Fundação** | Org, CI, Firebase dev/prod, rules + tests (first task: validate `firestore.rules` and the CSP in the Emulator Suite), Hub shell with auth and idle lock | The owner logs in on the Hub and on an empty Flutter app. Rules tests are green |
| **R1 — Finance MVP** | Replace the finance spreadsheet for day-to-day use | A full month is recorded only in the app and closes with the same figures as the spreadsheet |
| **R2 — Tech MVP** | Replace the repairs spreadsheet | Real repairs run end-to-end: intake → quote with margins → payment → bridge confirmed in Finance → summary PDF in Drive |
| **R3 — Test MVP** | Android diagnostics + QR into WOs | A phone is tested before and after a repair, offline, and the comparison appears in the WO and the PDF |
| **R4 — Património** | Investments, quotes, CA, PPR, Desafio, Calculadora, warranties, vehicles, alerts | Net worth tracked monthly against the annual goal |
| **R5 — Completo** | `/check` web, stock, full dashboards, GDPR, encrypted automatic backups, Web Push, iOS PWA polish | Everything in the specification is available |
| **R6 — Opcional** | SideStore iOS build, post-MVP tests (GPS, SIM, magnetometer, barometer), per-category budgets | — |

## Scope per release

### R0 — Fundação

- GitHub org `castros-labs`, repos, rulesets, environments, Dependabot, CodeQL, secret scanning ([environments checklist](06-operations/environments.md#prerequisites-r0-checklist))
- Firebase `castros-labs-dev` / `castros-labs-prod`, rules + indexes from this repo, **rules test suite in the Emulator Suite** (RNF-12) and CSP validation
- Contracts pipeline: JSON Schema → TS + Zod and Dart models, CI diff check (RNF-25), shared test vectors wired into both test suites
- Hub shell (RF-HUB-01…10), Flutter template shared by finance and tech (flavors, Riverpod, go_router, FlutterFire, biometric lock, `FLAG_SECURE`, boundary lint)
- Admin scripts: `set-owner-claim`, `revoke-sessions`

### R1 — Finance MVP

- Onboarding (accounts, opening balances, payment methods, 23 categories), all transaction types, third parties, recurring pending items
- Quick add ≤ 3 taps, categorisation engine with learning, credit cards (day-16 rule), Round Up
- Monthly summaries + Hub dashboard v1, audit log, manual backup + verify
- **"Hoje" screens**: Hub landing page and Finance home with the common rules ([08-daily-dashboards](08-daily-dashboards.md)); they grow with each module

### R2 — Tech MVP

- Clients and devices (with "quem recomendou" and the referrer ranking, device unlock code), WO lifecycle (8 states incl. Aguarda Reparação + Concluída/cancelled + Em Garantia), provisional → final numbering
- Tech **"Hoje"** screen; part order tracking; suppliers with warranty terms; supplier claims (RMA) with video, tracking and shipping refunds
- **Quote window**: client prices from part costs with the degressive internal margin (whole euros), manual margins and profiles, gift lines, labour 20 € by default, totals in multiples of 5 € adjusted towards a bracketed target below the cheapest reference shop
- **Price book** fed by every quote, with reference-shop prices and history
- Cancelled WOs: keep parts in inventory or return them to the supplier, with the loss and return bridge events
- Parts, payments, bridge producer + Finance inbox, consumables & tools tab
- Google Drive + upload queue, photos, intake and service-summary PDFs (client prices only)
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

## Future ideas — AI agents (exploration)

To explore after the core is stable. Every option must respect the **0 € constraint** and the privacy rules (no client or financial data sent to a third party without an explicit decision, recorded in an ADR).

| Area | Idea | Notes for the exploration |
|---|---|---|
| **Finance** | Extract data from an invoice or receipt (photo or screenshot) and **pre-fill** the transaction: amount, date, entity, possibly the category and a warranty | On-device text recognition (e.g. ML Kit, free and offline) + parsing rules as a first step; an LLM only if a free tier fits and the data stays acceptable. The owner always confirms before saving |
| **Tech** | An **agent you message** to open WOs ("abre uma WO para o portátil do cliente A, ecrã partido") and check statuses ("em que estado está a WO-0042?", "que peças estão por chegar?") | Same use cases as the app (create WO, change status, list), every write confirmed by the owner. Channel (in-app chat or a messaging bot) and model to be chosen for 0 € and data minimisation |
