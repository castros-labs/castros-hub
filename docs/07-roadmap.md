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
  S0["S0 · Site estático"] --> S1["S1 · Site gerido no Hub"] --> S2["S2 · Ligação à Tech"]
  R0 -.-> S1
  R2 -.-> S2
  S2 --> T
```

| Release | Goal | Usable when |
|---|---|---|
| **R0 — Fundação** | Org, CI, Firebase dev/prod, rules, contracts pipeline, shared Dart packages, Hub shell with auth and idle lock | The owner logs in on the Hub and on an empty Flutter app |
| **R1 — Finance MVP** | Replace the finance spreadsheet for day-to-day use, receipts scanned into Drive | A full month is recorded only in the app and closes with the same figures as the spreadsheet |
| **R2 — Tech MVP** | Replace the repairs spreadsheet | Real repairs run end-to-end: intake → quote with margins → payment → bridge confirmed in Finance → summary PDF in Drive |
| **R3 — Test MVP** | Android diagnostics + QR into WOs | A phone is tested before and after a repair, offline, and the comparison appears in the WO and the PDF |
| **R4 — Património** | Investments, quotes, CA, PPR, Desafio, Calculadora, warranties, vehicles, alerts | Net worth tracked monthly against the annual goal |
| **R5 — Completo** | `/check` web, stock on the Hub, full dashboards, GDPR, encrypted automatic backups, Web Push, iOS PWA polish | Everything in the specification is available |
| **R6 — Opcional** | SideStore iOS build, post-MVP tests (GPS, SIM, magnetometer, barometer), per-category budgets | — |
| **T — Grande teste final** | Test everything at once: shared vectors, Gherkin scenarios, rules tests in the Emulator Suite (RNF-12), CSP, PDF snapshots, end-to-end flows, domain coverage (RNF-23) | Everything passes and every "Usable when" above is checked. Only then does real data enter |

### Public site phases

The site (`castrosfix.pt`, repository `castros-site`, [ADR-0015](adr/0015-public-site-separate-project.md)) runs beside the releases. **No phase blocks R1 or any other release.**

| Phase | When | Goal | Usable when |
|---|---|---|---|
| **S0 — Site estático** | Now | Pages with photos, in Portuguese and English, behind the QR of the printed cards, and a message form on the contact page | `castrosfix.pt` and `www` open the site over HTTPS, the three contacts work on a phone, and a message sent from the page is read in the Hub |
| **S1 — Site gerido no Hub** | Any time after R0 | Prices, contents in the Site module of the Hub, publishing job | A price changed in the Hub is online within an hour of "Publicar site" |
| **S2 — Ligação à Tech** | After R2 | Quote requests, tracking, reviews, before/after works, statistics | In dev, a request becomes a WO, the client follows it on the site and leaves a review. In production the forms open after the final test |

## Development approach

Decided on 2026-12-21.

- The releases are built **in order, as fast as possible**, one slice (a few RFs) per Claude Code session: plan mode → implement until it builds and opens → commit + PR reviewed by the owner → clear the context.
- **No automated tests during the slices.** Code must build and pass the analyzers (`flutter analyze`, `tsc`, lint). All tests, the ones the NFRs require included, are written and run in the **Grande teste final** after R6.
- The "Usable when" column becomes the acceptance checklist of the final test.
- **No real data** (personal finances, clients, devices) in any environment until the final test passes. Development uses the seed data from the docs. The only exceptions are in the public site: it shows the owner's own contacts, area and prices ([environments](06-operations/environments.md#rules)) and receives messages on the contact page ([ADR-0016](adr/0016-contact-messages-before-final-test.md)).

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
- Monthly summaries + Hub dashboard v1, audit log and its view, manual backup (Drive or download) + verify, local restore script
- **"Hoje" screens**: Hub landing page and Finance home with the common rules ([08-daily-dashboards](08-daily-dashboards.md)); they grow with each module
- Hub: bulk changes of category and "Por conta de", CSV export, keyboard shortcuts (RF-FIN-88, 89) and "Anexar fatura" (RF-FIN-77, 82, 83)

### R2 — Tech MVP

- Clients and devices, first in the app and then on the Hub (with "quem recomendou" and the referrer ranking, device unlock code), WO lifecycle (8 states incl. Aguarda Reparação + Concluída/cancelled + Em Garantia), provisional → final numbering
- Hiding and reordering the cards of the Hub's "Hoje" (RF-HUB-43): on the Hub, with the Tech card
- Tech **"Hoje"** screen with the notifications of the phone, the days of each alert and the referrer ranking: in the Tech app
- Suppliers with warranty terms, and claims to them (RMA) with video, tracking, refunds and the replacement part: in the Tech app
- **Quote window**: client prices from part costs with the degressive internal margin (whole euros), manual margins and profiles, gift lines, labour 20 € by default, totals in multiples of 5 € adjusted towards a bracketed target below the cheapest reference shop
- **Price book** fed by every quote, with reference-shop prices and history
- Part orders: buying, arrival and late orders are in the Tech app, with the suppliers, and then in the Hub
- Stock with average cost, and cancelled WOs whose parts are kept in inventory or returned to the supplier, with the loss and the bridge events of returns and refunds: in the Tech app
- Parts, payments, bridge producer + inbox in the Finance app, consumables & tools tab with the register of tools. The "Ponte" page of the Hub, which confirms several at once, comes with the Tech on the Hub
- Drive folders for WOs, photos, intake and service-summary PDFs (client prices only): in the Tech app
- Invoice of the supplier linked to what was bought (parts, a lot, a consumable or a tool), from paper or a PDF: in the Tech app
- Upload queue of the Hub, for photos taken without a connection, with "Enviar pendentes (n)" (RF-HUB-16, 17): in R1 the Hub sends a receipt at once
- Profit of the month and of the year in the Tech app, worked out on the phone: no totals are stored
- Tech on the Hub, first to read: bench in columns or as a table, WOs, clients, devices, claims and the dashboard, with the Tech in "Hoje"
- Tech on the Hub, states and payments: drag a card or use "Mudar estado", approve or decline a quote, deliver, conclude as cancelled with the destination of the parts, reopen, receive in warranty, and register, correct or annul payments. Only with a connection
- Tech on the Hub, intake: new WO on one page with its final number at once, and edit or delete WOs, clients and devices, with the unlock code, "quem recomendou" and thank-yous. The other pages come later. Parts still under the warranty of the supplier and the number of parts bought from each one come together
- Tech on the Hub, quotes: the same quote window, prices and draft as the app, with the parts on the left and the total on the right, sent by WhatsApp, call or in person. Reference-shop prices are typed in the quote
- Tech on the Hub, reference prices: the price book with its filters, the shop prices of several parts typed in the list, the history chart, the merge of repeated parts (no way back) and CSV export. The dashboard counts the stale and the missing ones
- Tech on the Hub, part orders and suppliers: order one or several parts, say that they arrived, correct or annul a purchase, parts outside the quote or from the stock, and the suppliers page. Invoices, claims and refunds of returned parts stay in the app

### R3 — Test MVP

- Hub Test module + catalog publishing job
- Castro's Test APK (seed catalog, 25 Android runners, CT1 QR), pairing QR, QR import in Tech and Hub, pre/post comparison, manual checklists

### R4 — Património

- Portfolios, trades, holdings, quotes job; Certificados de Aforro; PPR; Desafio; Calculadora
- Warranties (Drive invoices), vehicles and deadlines, notification schedule and Android local alerts, net-worth snapshots

### R5 — Completo

- `/check` web (iOS and laptops), stock on the Hub, full dashboards, GDPR anonymisation, automatic and encrypted backups, generic Web Push, iOS PWA polish, WCAG audit

### R6 — Opcional

- SideStore build, post-MVP tests, per-category budgets

### S0 — Site estático

- `castros-site` with Início, Serviços, Como funciona, Sobre, Contactos and 404 (RF-SITE-01…07, 09…11, 36…42), in Portuguese and English, with the texts and photos in the repository
- Firebase project `castros-labs-public` (Hosting only), site `castrosfix`, domain and `www` redirect, keyless deploy
- Contact messages (RF-SITE-43, 44) and privacy page (RF-SITE-35); second Firebase app and page Mensagens in the Hub (RF-HUB-44, 55); Firestore, Auth and rules in `castros-labs-public` (RB-12)

### S1 — Site gerido no Hub

- English texts in the `site-content` contract and in the Site module: today the contract has one language
- Prices (RF-SITE-08), travel fees (RF-SITE-10), pages built from the published version (RF-SITE-06, 07, 09), publishing job (RF-SITE-12…15)
- Contents and publication in the Site module of the Hub (RF-HUB-45…47, 50, 54)
- `castros-labs-public-dev`, with Firestore, Auth and rules (RB-12)

### S2 — Ligação à Tech

- Site: quote requests, tracking, reviews, works, statistics (RF-SITE-16…34)
- Hub: gallery, moderation, requests, statistics, form switch (RF-HUB-48, 49, 51…53)
- Tech: requests in "Hoje" and conversion, tracking updates, review invites (RF-TECH-92…97); second Firebase app in `castros_core`

### T — Grande teste final

- Shared vectors wired into the Dart and TypeScript suites; Gherkin scenarios of every repo; rules tests (allow and deny) in the Emulator Suite; CSP; PDF golden snapshots; Playwright smoke tests on the Hub; integration tests of the APK on an emulator
- Site: rules tests of the public project (every row of its matrix), daily caps, forms closed and open, publication of an invalid version
- Fix what fails, then start using the apps with real data and open the site's forms (`site/settings.formsOpen`)

## Future ideas — AI agents (exploration)

To explore after the core is stable. Every option must respect the **0 € constraint** and the privacy rules (no client or financial data sent to a third party without an explicit decision, recorded in an ADR).

| Area | Idea | Notes for the exploration |
|---|---|---|
| **Site** | Price simulator: brand → model → fault, from the price book of Castro's Tech | Client prices only; needs enough quotes recorded first |
| **Finance** | Beyond the R1 receipt scan: suggest the category or "Tem garantia" from the receipt lines, or read receipts without a QR better | Only if it stays on the phone or a free tier fits the privacy rules, recorded in a new ADR (see [ADR-0012](adr/0012-on-device-receipt-reading.md)). The owner always confirms before saving |
| **Tech** | An **agent you message** to open WOs ("abre uma WO para o portátil do cliente A, ecrã partido") and check statuses ("em que estado está a WO-0042?", "que peças estão por chegar?") | Same use cases as the app (create WO, change status, list), every write confirmed by the owner. Channel (in-app chat or a messaging bot) and model to be chosen for 0 € and data minimisation |
