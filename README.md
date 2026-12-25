# castro's hub

> Global web backoffice of the **castros-labs** ecosystem — one portal, three modules (Finance, Tech, Test), zero running cost.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Status](https://img.shields.io/badge/status-specification-orange)
![Stack](https://img.shields.io/badge/stack-React%20%2B%20Vite%20%2B%20TypeScript-61dafb)
![Backend](https://img.shields.io/badge/backend-Firebase%20Spark%20(0%E2%82%AC)-ffca28)

`castros-hub` is the **single source of truth for the architecture** of the whole ecosystem. Besides the Hub web app, it hosts the shared Firebase configuration, the JSON Schema contracts and all global documentation.

## The ecosystem

| Piece | Repo | Type | Purpose |
|---|---|---|---|
| **castro's hub** | `castros-hub` (this repo) | React PWA + public `/check` site | Backoffice for all modules, available 24/7 from any browser |
| **castros-finance** | [`castros-finance`](https://github.com/castros-labs/castros-finance) | Flutter (Android) | Personal finance: accounts, credit cards, categorisation, investments, warranties, alerts |
| **Castro's Tech** | [`castros-tech`](https://github.com/castros-labs/castros-tech) | Flutter (Android) | Repair hobby: work orders (`WO`), clients, parts, stock and isolated accounting |
| **Castro's Test** | [`castros-test`](https://github.com/castros-labs/castros-test) | Flutter (Android APK) + web `/check` | Offline plug-and-play hardware diagnostics that hand a report over via QR code |
| **Public site** | [`castros-site`](https://github.com/castros-labs/castros-site) | Astro, static (`castrosfix.pt`) | Prices, contacts, quote requests, repair tracking and reviews. Managed from the Hub |

```mermaid
flowchart LR
  subgraph Owner["Owner (single user)"]
    HUB["castro's hub<br/>React PWA"]
    FIN["castros-finance<br/>Flutter"]
    TECH["Castro's Tech<br/>Flutter"]
  end
  subgraph Bench["Device under repair (no auth)"]
    TEST["Castro's Test<br/>APK / castros-check.web.app"]
  end
  FS[("Cloud Firestore<br/>finance / tech / testCatalog / bridge")]
  SITE["Public site<br/>castrosfix.pt"]
  FSP[("Cloud Firestore<br/>public project")]
  DRIVE[("Google Drive<br/>drive.file")]
  GHA["GitHub Actions<br/>cron + CI/CD"]
  HOST["Firebase Hosting<br/>hub + check sites"]

  HUB <--> FS
  FIN <--> FS
  TECH <--> FS
  HUB <--> FSP
  TECH <--> FSP
  SITE --> FSP
  HUB --> DRIVE
  FIN --> DRIVE
  TECH --> DRIVE
  GHA -- "quotes, catalog export,<br/>generic web push" --> FS
  GHA -- deploy --> HOST
  TEST -- "GET catalog-v{n}.json" --> HOST
  TEST -. "QR code (offline)" .-> TECH
  TECH -. "pairing QR (optional)" .-> TEST
```

## Key principles

- **0 € / month, no credit card.** Firebase Spark, GitHub (public repos), Google Drive API. No Cloud Functions, no Cloud Storage ([ADR-0001](docs/adr/0001-zero-cost-platform.md)).
- **Offline-first everywhere.** Firestore persistent cache, a local upload queue for Drive and a fully offline diagnostics app.
- **Logical isolation of money.** Personal finance and the repair hobby never share collections. The only link is an idempotent `bridge/` of pending events ([ADR-0003](docs/adr/0003-single-project-logical-isolation.md)).
- **Public data in its own project.** Whatever visitors read or write lives in a separate Firebase project, so abuse never reaches the owner's apps ([ADR-0015](docs/adr/0015-public-site-separate-project.md)).
- **Least-privilege automation.** CI never holds an Admin SDK key. It uses a rules-restricted `bot` user and a Hosting-only service account ([ADR-0006](docs/adr/0006-least-privilege-automation.md)).
- **Contracts first.** Dart and TypeScript stay in sync through JSON Schema in [`contracts/`](contracts/).

## Repository layout

```
castros-hub/
├── README.md
├── LICENSE
├── .env.example            # variable names only, never values
├── docs/                   # global documentation (start at docs/README.md)
├── contracts/              # JSON Schema shared by every app + valid examples
├── brand/                  # Castro's logo, icon and design principles
├── packages/               # shared Dart packages castros_contracts + castros_core (ADR-0011)
├── firebase/               # firebase.json, .firebaserc, firestore.rules, firestore.indexes.json
├── src/                    # the Hub (React + Vite + TypeScript PWA)
└── scripts/                # admin scripts (owner's PC only) and CI checks
```

The public `/check` site arrives later. See the [roadmap](docs/07-roadmap.md) (release order only, no deadlines).

## Running locally

Node (version in `.nvmrc`) and Java 21+ for the emulators.

```sh
npm install
npm run emulators          # terminal 1: Auth + Firestore emulators (project demo-castros)
npm run dev                # terminal 2: http://localhost:5173
```

Sign in with a fake Google account in the emulator popup, then give it the owner claim and sign in again:

```sh
node scripts/admin/set-owner-claim.ts --emulator --email <that e-mail>
```

Checks: `npm run lint`, `npm run typecheck`, `npm run build`, `npm run bundle:check`, `npm run contracts:check`.

## Documentation

Start at **[docs/README.md](docs/README.md)**. Highlights:

- [Overview and glossary](docs/00-overview.md)
- [C4 – Context](docs/02-architecture/c4-context.md) · [C4 – Containers](docs/02-architecture/c4-containers.md)
- [Firestore schema](docs/03-data/firestore-schema.md) · [Security rules](docs/03-data/security-rules.md)
- [Critical flows](docs/04-flows/README.md) · [Security](docs/05-security.md) · [Roadmap](docs/07-roadmap.md)

## Conventions

- **Branching:** trunk-based, short-lived `feat/*` and `fix/*` branches, squash merge into `main`.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/) (`feat(hub): …`, `fix(rules): …`).
- **Versioning:** [SemVer](https://semver.org/), one tag per release (`hub-v1.2.0`).
- **Languages:** English for code, Firestore names, commits, README files, ADRs and diagrams. Portuguese (PT-PT) for requirements (`US`, `RF`, `RNF`) and the glossary.
- **Secrets:** never committed. Use `.env` (git-ignored) locally and GitHub Secrets in CI. Firebase web config values are public identifiers, not secrets.
- **Data:** no real personal or financial data in code, fixtures or screenshots.

## License

[MIT](LICENSE) © castros-labs
