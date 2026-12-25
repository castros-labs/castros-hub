# C4 — Level 2: Containers

```mermaid
C4Container
  title Containers — castros-labs

  Person(owner, "Owner")

  System_Boundary(hubsys, "castro's hub (repo castros-hub)") {
    Container(hubspa, "Hub SPA / PWA", "React, Vite, TypeScript, TanStack, shadcn/ui", "Backoffice for Finance, Tech and Test modules. Offline cache, upload queue, backups, PDF, QR import.")
    Container(checkweb, "/check web app", "React, Vite (separate entry)", "Public diagnostics for iOS and laptops. No auth. Same QR output as the APK.")
    Container(checkstatic, "Check static assets", "Firebase Hosting site castros-check", "catalog-v{n}.json, catalog-latest.json, version.json, castros-test.apk")
  }

  Container(finapp, "castros-finance", "Flutter, Riverpod, Drift", "Personal finance Android app. Local notifications. FLAG_SECURE + biometrics.")
  Container(techapp, "Castro's Tech", "Flutter, Riverpod, Drift", "Repair Android app. QR import, pairing QR, PDFs, bridge producer.")
  Container(testapp, "Castro's Test", "Flutter (APK)", "Offline test runner with embedded baseline catalog. Generates CT1 QR.")

  System_Boundary(fb, "Firebase project castros-labs-prod (Spark)") {
    Container(auth, "Firebase Auth", "Google provider + email/password (bot)", "Owner identity with custom claim owner. Bot identity with claim role=bot.")
    ContainerDb(fs, "Cloud Firestore", "NoSQL document DB", "finance, tech, testCatalog, bridge, notifications, audit, system")
  }

  Container(site, "Public site", "Astro, TypeScript (repo castros-site)", "castrosfix.pt. Static pages; forms, tracking and visit counter without an account.")

  System_Boundary(fbp, "Firebase project castros-labs-public (Spark)") {
    ContainerDb(fsp, "Cloud Firestore (public)", "NoSQL document DB", "site, gallery, leads, reviewInvites, reviews, publicTracking, siteStats")
  }

  System_Boundary(gh, "GitHub (org castros-labs)") {
    Container(jobs, "Scheduled jobs", "GitHub Actions (Node 22)", "update-quotes, publish-catalog, daily-push, keepalive")
    Container(cicd, "CI/CD", "GitHub Actions", "lint, test, rules-test, build, preview channels, deploy, APK release")
  }

  System_Ext(drive, "Google Drive API v3", "drive.file")
  System_Ext(quotes, "Quote providers", "Yahoo Finance + fallback")
  System_Ext(push, "Web Push services")

  Rel(owner, hubspa, "Uses", "HTTPS")
  Rel(owner, finapp, "Uses")
  Rel(owner, techapp, "Uses")
  Rel(hubspa, auth, "Google Sign-In")
  Rel(finapp, auth, "Google Sign-In")
  Rel(techapp, auth, "Google Sign-In")
  Rel(hubspa, fs, "Reads/writes", "Firestore Web SDK, persistent cache")
  Rel(finapp, fs, "Reads/writes", "FlutterFire, offline persistence")
  Rel(techapp, fs, "Reads/writes", "FlutterFire, offline persistence")
  Rel(site, fsp, "Creates requests and reviews, reads one repair", "REST, no account")
  Rel(hubspa, fsp, "Edits, publishes, moderates", "second Firebase app")
  Rel(techapp, fsp, "Requests, tracking, invites", "second Firebase app")
  Rel(hubspa, drive, "Uploads, folders, backups", "GIS token + REST")
  Rel(finapp, drive, "Uploads invoices", "google_sign_in + REST")
  Rel(techapp, drive, "Uploads photos/PDFs", "google_sign_in + REST")
  Rel(testapp, checkstatic, "GET catalog + version", "HTTPS, optional")
  Rel(checkweb, checkstatic, "GET catalog", "HTTPS")
  Rel(testapp, techapp, "Report", "QR CT1 (camera)")
  Rel(checkweb, techapp, "Report", "QR CT1 (camera)")
  Rel(jobs, auth, "Signs in as bot")
  Rel(jobs, fs, "quotes write, catalog read, schedule read", "REST, rules-restricted")
  Rel(jobs, quotes, "Fetch prices")
  Rel(jobs, push, "Generic push", "VAPID")
  Rel(cicd, checkstatic, "Deploy", "Hosting-only SA")

  UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="2")
```

## Readable view

Mermaid's C4 layout gets crowded with many relations. This flowchart shows the same containers and relations.

```mermaid
flowchart LR
  owner(["👤 Owner"])

  subgraph hubrepo["castros-hub · Firebase Hosting"]
    hubspa["Hub SPA / PWA<br/><i>React · Vite · TS</i>"]
    checkweb["/check web<br/><i>React · Vite, no auth</i>"]
    checkstatic[["Check static assets<br/>catalog-v{n}.json · version.json · APK"]]
  end

  subgraph android["Android (Flutter)"]
    finapp["castros-finance"]
    techapp["Castro's Tech"]
  end

  subgraph client["Client device (untrusted)"]
    testapp["Castro's Test APK"]
  end

  subgraph fb["Firebase project (Spark)"]
    auth["Firebase Auth<br/>owner · bot"]
    fs[("Cloud Firestore")]
  end

  visitor(["👤 Visitor"])
  site["Public site<br/><i>Astro, static</i>"]
  fsp[("Cloud Firestore<br/>public project")]

  subgraph gh["GitHub Actions"]
    jobs["Scheduled jobs<br/>quotes · catalog · push · keepalive"]
    cicd["CI/CD"]
  end

  drive[("Google Drive<br/>drive.file")]
  quotes["Quote providers"]
  push["Web Push services"]

  owner --> hubspa & finapp & techapp
  hubspa & finapp & techapp -- "Google Sign-In" --> auth
  hubspa & finapp & techapp <-- "Firestore SDK, offline cache" --> fs
  hubspa & finapp & techapp -- uploads --> drive
  visitor --> site
  site -- "no account" --> fsp
  hubspa & techapp <-- "second Firebase app" --> fsp
  testapp -- "GET catalog / version (optional)" --> checkstatic
  checkweb -- "GET catalog" --> checkstatic
  testapp -. "QR CT1" .-> techapp
  checkweb -. "QR CT1" .-> techapp
  techapp -. "pairing QR" .-> testapp
  jobs -- "bot (rules-restricted)" --> fs
  jobs --> quotes
  jobs --> push
  cicd -- "Hosting-only SA" --> checkstatic
  cicd -- deploy --> hubspa
```

## Container catalogue

| Container | Technology | Hosting / runtime | Persistent state | Notes |
|---|---|---|---|---|
| **Hub SPA / PWA** | React 19, Vite, TypeScript, TanStack Router + Query, Tailwind + shadcn/ui, Recharts, react-hook-form + Zod, `@react-pdf/renderer` | Firebase Hosting site `castros-hub` (`castros-hub.web.app`) | Firestore persistent cache (IndexedDB), upload queue (IndexedDB), theme (localStorage) | Code split per module; service worker for the app shell and push |
| **/check web app** | React + Vite, separate entry point in the same repo | Firebase Hosting site `castros-check` (`castros-check.web.app`) | Service worker cache of the app and the latest catalog | No Firebase SDK, no auth code in the bundle; its own CSP |
| **Check static assets** | Static files | Same site as `/check` | — | `catalog-v{n}.json` (immutable), `catalog-latest.json`, `version.json`, `castros-test.apk` |
| **castros-finance** | Flutter 3.x, Riverpod, go_router, Drift, FlutterFire, `local_auth`, `flutter_local_notifications`, WorkManager | Android 8.0+ | Firestore offline cache, Drift (upload queue, notification schedule mirror) | `FLAG_SECURE` mandatory |
| **Castro's Tech** | Same base as finance, plus `mobile_scanner`, `qr_flutter`, `pdf`/`printing` | Android 8.0+ | Firestore offline cache, Drift | `FLAG_SECURE` optional (off by default) |
| **Castro's Test** | Flutter (sensors_plus, camera, record, nfc_manager, flutter_blue_plus, local_auth…), `qr_flutter`, `mobile_scanner` | Client Android devices, sideloaded | Cached catalog JSON; temporary recordings deleted at the end | No telemetry, no Firebase SDK |
| **Firebase Auth** | Google provider (owner), email/password (bot) | Google | — | Custom claims set by a local Admin SDK script |
| **Cloud Firestore** | Native mode, `eur3` (multi-region Europe) or `europe-west1` | Google | All structured data | Rules in [`firebase/firestore.rules`](../../firebase/firestore.rules) |
| **Public site** | Astro, TypeScript, static output (repo `castros-site`) | Hosting site `castrosfix` of the public project (`castrosfix.pt`) | None | No cookies, no storage, no Firebase SDK: the few calls use the Firestore REST API. Hourly publishing job in its own repository |
| **Cloud Firestore (public project)** | Native mode, `eur3` | Google | Site content, requests, invites, reviews, tracking, counters | Rules in [`firebase/public/firestore.rules`](../../firebase/public/firestore.rules) ([ADR-0015](../adr/0015-public-site-separate-project.md)) |
| **Scheduled jobs** | GitHub Actions, Node 22, Firebase JS SDK (client, as bot), `web-push` | GitHub-hosted runners | None (stateless) | Cron + `workflow_dispatch`, SHA-pinned actions |
| **CI/CD** | GitHub Actions | GitHub-hosted runners (macOS only for the optional R6 iOS build) | — | Hosting preview channels per PR |

## Firebase projects and Hosting sites

| Environment | Project ID (placeholder) | Hub site | Check site |
|---|---|---|---|
| Development | `castros-labs-dev` | `castros-hub-dev` | `castros-check-dev` |
| Production | `castros-labs-prod` | `castros-hub` | `castros-check` |

The public site has its own pair of projects ([ADR-0015](../adr/0015-public-site-separate-project.md)): `castros-labs-public-dev` (site `castrosfix-dev`) and `castros-labs-public` (site `castrosfix`).

Site IDs are global across Firebase and must be confirmed as available when the projects are created (R0). See [environments](../06-operations/environments.md).

## Data ownership per container

| Path | Hub | finance app | tech app | test app | bot |
|---|---|---|---|---|---|
| `finance/main/**` | RW | RW | — (lint) | — | — |
| `finance/market` (doc) | RW | RW | — | — | R |
| `finance/market/quotes/*` | R | R | — | — | **W** |
| `tech/main/**` | RW | — (lint) | RW | — | — |
| `testCatalog/**` | RW (publish) | — | R | via Hosting JSON | R |
| `bridge/main/events/*` | RW | RW (confirm) | RW (produce) | — | — |
| `notifications/main/schedule/*` | RW | RW | RW | — | R + `lastNotifiedAt` |
| `notifications/main/pushSubscriptions/*` | RW | — | — | — | R + `invalidAt` |
| `audit/main/entries/*` | C + R | C | C | — | — |
| `system/settings` | RW | R | R | — | — |

In the public project, the Hub reads and writes everything, the tech app reads and deletes `leads` and writes `leads.status`, `reviewInvites` and `publicTracking`, and visitors have only what [security-rules](../03-data/security-rules.md#public-project) lists. The finance app, the test app and the bot never connect to it.

"— (lint)" means the rules would technically allow it (same owner identity), but the domain-boundary lint in CI forbids the import ([ADR-0003](../adr/0003-single-project-logical-isolation.md)).
