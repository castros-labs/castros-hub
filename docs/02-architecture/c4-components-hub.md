# C4 — Level 3: Components of the Hub SPA

> Internal structure of the `Hub SPA / PWA` container. Folder names are the planned `src/` layout.

```mermaid
C4Component
  title Components — castro's hub SPA

  Container_Boundary(spa, "Hub SPA / PWA") {
    Component(shell, "App Shell", "React, TanStack Router", "Layout, module switcher, theme, PT-PT formatting, sync indicator")
    Component(session, "Auth & Session", "Firebase Auth, idle timer", "Google Sign-In, owner-claim gate, 30-min lock screen, sign-out + cache wipe")
    Component(finui, "Finance module", "React feature folder", "Dashboards, accounts, transactions, rules, investments, warranties, bridge inbox")
    Component(techui, "Tech module", "React feature folder", "WOs, clients, devices, parts, stock, payments, PDFs, QR import")
    Component(testui, "Test module", "React feature folder", "Tests, profiles, checklists, publish snapshot, 'Publicar agora' link")
    Component(domain, "Domain libs", "Pure TypeScript", "money, dates, categorisation engine, card accounting month, round up, allocation, WO maths")
    Component(repos, "Repositories", "Firestore Web SDK", "Typed data access per root collection; batched writes; summaries via increment")
    Component(contracts, "Contracts", "Generated TS types + Zod", "Generated from JSON Schema in contracts/")
    Component(drivesvc, "Drive service", "GIS token client + REST", "Folder resolver, sha256 dedupe, uploader")
    Component(queue, "Upload queue", "IndexedDB (idb)", "Persistent queue, retry/backoff, 'Enviar pendentes (n)'")
    Component(pdf, "PDF renderer", "@react-pdf/renderer + embedded TTF", "Intake receipt and service summary from the WO document model")
    Component(qr, "QR import", "zxing-wasm, fflate, Base45", "Webcam/image scan, multi-part reassembly, CRC32, schema validation")
    Component(backup, "Backup service", "Web Worker, CompressionStream, WebCrypto", "Export, gzip, verify; AES-GCM and retention in R5 (restore is a local admin script)")
    Component(pushc, "Push client", "Service Worker, Push API", "Subscription management, generic notification display")
    Component(audit, "Audit logger", "Repository helper", "Append-only entries for sensitive actions")
  }

  ContainerDb(fs, "Cloud Firestore")
  System_Ext(drive, "Google Drive API")
  System_Ext(gha, "GitHub Actions UI")

  Rel(shell, session, "Guards routes")
  Rel(shell, finui, "Lazy-loads")
  Rel(shell, techui, "Lazy-loads")
  Rel(shell, testui, "Lazy-loads")
  Rel(finui, domain, "Uses")
  Rel(techui, domain, "Uses")
  Rel(finui, repos, "Reads/writes")
  Rel(techui, repos, "Reads/writes")
  Rel(testui, repos, "Reads/writes, publish")
  Rel(repos, contracts, "Validates with")
  Rel(repos, fs, "Firestore SDK")
  Rel(techui, pdf, "Generates")
  Rel(techui, qr, "Imports diagnostics")
  Rel(finui, queue, "Enqueues invoices")
  Rel(techui, queue, "Enqueues photos/PDFs")
  Rel(queue, drivesvc, "Uploads via")
  Rel(drivesvc, drive, "REST v3")
  Rel(backup, repos, "Reads all collections")
  Rel(backup, drivesvc, "Uploads backup")
  Rel(testui, gha, "Opens dispatch page")
  Rel(finui, audit, "Logs deletes/reversals")
  Rel(techui, audit, "Logs deletes/anonymisation")
  Rel(testui, audit, "Logs publication")

  UpdateLayoutConfig($c4ShapeInRow="4", $c4BoundaryInRow="1")
```

## Planned source layout

```
src/
├── app/                 # shell: router, layout, theme, providers, sync indicator, "Hoje" (joins what each module gives it)
├── components/          # UI shared by the modules, without data
├── core/
│   ├── auth/            # Auth & Session (owner gate, idle lock)
│   ├── firebase/        # SDK init (emulators in dev), persistent cache, reference data by changes only; `firestoreLite.ts`, without a copy, for what is read from the server; `serverWrites.ts`, the transactions of both modules; second app `public`, memory cache
│   ├── drive/           # Drive permission, calls, folders and texts; the upload queue in R2
│   ├── push/            # push subscription + service worker glue
│   └── i18n/            # pt-PT formatters
├── contracts/           # GENERATED from ../contracts (do not edit)
├── domain/
│   ├── shared/          # money (cents), dates (Europe/Lisbon), ids
│   ├── finance/         # month comparison, statements, recurring dates, filters, entities, NIF; later categorisation, round up, allocation, challenge
│   ├── tech/            # bench, alerts, states, parts, stock, payments, cancelled WOs, bridge events, claims, profit, referrals and KPIs; the intake, edits and unlock pattern; quote maths join with their page
│   └── backup/          # backup file: collections, type tags, header, checks. Also used by scripts/admin/restore-backup.ts
├── features/
│   ├── finance/         # Finance module UI (routes, components, hooks)
│   ├── tech/            # Tech module UI: bench, WOs, clients, devices, claims, dashboard; writes the intake, edits, deletions, states and payments (`data/*Writes.ts`), the rest to read only for now; pdf/ and qr/ later
│   ├── test/            # Test module UI (catalog management, publish)
│   ├── site/            # Site module UI (messages; from S1 on, contents and publish). Public project only
│   ├── backup/          # backup page, worker, "Estado do sistema" (Definições and "Hoje")
│   └── audit/           # audit view (Definições)
└── check/               # separate Vite entry for castros-check (no Firebase import allowed)
```

## Rules enforced by lint (`eslint-plugin-boundaries`)

| From | May import | Must never import |
|---|---|---|
| `features/finance` | `domain/finance`, `domain/shared`, `core/*`, `contracts` | `features/tech`, `domain/tech` |
| `features/tech` | `domain/tech`, `domain/shared`, `core/*`, `contracts` | `features/finance`, `domain/finance` |
| `features/test` | `domain/shared`, `core/*`, `contracts` | `features/finance`, `features/tech` |
| `features/site` | `domain/shared`, `core/*`, `contracts` | `features/finance`, `features/tech` |
| `features/backup` | `domain/backup`, `domain/shared`, `core/*`, `contracts` | Any other feature |
| `features/audit` | `domain/shared`, `core/*`, `contracts` | Any other feature |
| `domain/**` | `domain/shared`, `contracts` | React, Firebase, `core/*` (pure TypeScript) |
| `check/**` | `domain/shared`, `contracts`, QR codec | `firebase/*`, `core/auth`, `features/*` |

The **bridge inbox** in the Finance module reads `bridge/` through `core`-level repositories. It never imports Tech code, only the `bridge-event` contract.

## Parity between Dart and TypeScript

Some business rules exist in both stacks: the categorisation engine, the credit-card accounting month, Round Up, WO totals and the QR codec. To keep them identical, `contracts/test-vectors/*.json` holds shared input → expected-output cases that **both** test suites must pass (QR codec and the six finance rule sets are already defined).
