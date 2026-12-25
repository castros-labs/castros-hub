# 05 — Security

> A focused security section, as agreed: no full STRIDE. It lists the assets, the realistic threats for a single-owner system with **public repositories**, and the controls that address each one.

## 1. Assets

| Asset | Where | Sensitivity |
|---|---|---|
| Personal financial data (balances, transactions, investments) | Firestore `finance/`, Drive invoices, backups | **High** |
| Repair clients' personal data (name, phone, email) | Firestore `tech/main/clients`, WO snapshots, PDFs | **High (GDPR)** |
| Messages and quote requests from the site (name, phone or e-mail, free text) | Firestore `messages/` and `leads/` of the public project | **High (GDPR)**, 90 days at most |
| Owner's Google account | Google | **Critical** (single point of access) |
| CI credentials (bot password, Hosting SA, VAPID private key, APK keystore) | GitHub Secrets + owner's offline backup | High |
| Admin SDK key | Owner's PC only | **Critical** (bypasses rules) |
| Device-under-test data | Client device | Must **never** be collected |

## 2. Threats and controls

| # | Threat | Controls |
|---|---|---|
| T1 | Someone else signs in with a Google account | Rules require the `owner` claim (settable only through the Admin SDK) and the `google.com` provider. The UI signs out accounts without the claim |
| T2 | The owner's Google account is compromised | Google 2-Step Verification (prerequisite, documented in R0). `revoke-sessions` runbook. Biometric lock on finance |
| T3 | Lost or stolen phone | Device lock + biometrics (finance mandatory, tech optional), `FLAG_SECURE`, remote revocation (RB-03). Data stays in the Android app sandbox |
| T4 | A browser left unlocked | 30-minute idle lock (RF-HUB-03); "Terminar sessão" wipes the cache |
| T5 | Secret committed to a public repo | Secret scanning with push protection, `.env` git-ignored, `.env.example` with names only, PR checklist. Firebase web config is public by design |
| T6 | CI credential leak (or compromised third-party action) | Bot limited by rules to quotes, catalog read and notification markers. Hosting-only service account without a key, usable only from `main` in the matching GitHub environment. Actions pinned by SHA. No `pull_request_target`. Secrets exposed only to the jobs that need them (environment `production` with required reviewer = owner). Rotation runbook RB-04 |
| T7 | Abuse of the public API key (quota exhaustion, spam sign-ups) | API key restricted by HTTP referrer (web) and by package + SHA-1 (Android). No public Firestore reads in the private project (the catalog is static on Hosting). Spark never bills; worst case is an outage until the reset |
| T8 | Malicious QR (crafted payload) | Treated as untrusted input: header regex, CRC32, 4 KB inflate cap, JSON Schema, index bounds, notes as plain text only, never `innerHTML`. Fuzz tests ([RNF-16](01-requirements/non-functional-requirements.md)) |
| T9 | Forged diagnostic report | Cannot be prevented (an app without auth can't keep a secret). Accepted: the owner scans reports physically at the bench. The mandatory test-session token ties every report to one WO session and reduces mix-ups, not forgery ([ADR-0005](adr/0005-offline-qr-diagnostics-transport.md)) |
| T10 | Castro's Test leaks data from the client device | No telemetry, no Firebase SDK, no device identifiers, recordings deleted at the end, minimal permissions requested just-in-time. Network limited to `catalog-*.json` and `version.json` |
| T11 | Tampered APK distributed to clients | APK signed with the release keystore (GitHub Secret + offline backup). SHA-256 of the APK published in `version.json` and in the GitHub Release |
| T12 | XSS in the Hub | React escaping; strict CSP (no `unsafe-eval`, no third-party scripts beyond Google auth); `@react-pdf` rendering instead of HTML-to-PDF |
| T13 | Data loss (bug, accidental delete) | Soft deletes, audit log, weekly backups (8 weekly + 12 monthly), restore drill every quarter |
| T14 | Drive over-permission | Scope `drive.file` only: the apps see only files they created |
| T15 | Personal data in notifications on a locked screen | Web Push is generic. Android notifications are local and only show on the owner's device |
| T16 | Cross-domain data mixing (Finance ↔ Tech) | Separate collections, bridge with a neutral category, CI boundary lint ([ADR-0003](adr/0003-single-project-logical-isolation.md)) |
| T17 | Client device unlock codes exposed | **Accepted risk, hobby scope** ([ADR-0010](adr/0010-device-unlock-code-hobby-scope.md)): stored on the device record under owner-only rules (Google encrypts Firestore at rest), hidden in the UI until "Mostrar", no copy, never in PDFs, messages, exports or logs; included in backups (use the backup passphrase); deleted on anonymisation. If the activity becomes a business: stop storing codes digitally |
| T18 | Flood of the public site (fake requests, inflated counters, quota exhaustion) | Separate Firebase project, so the owner's apps never stop ([ADR-0015](adr/0015-public-site-separate-project.md)). Rules: exact fields, 50 messages, 50 requests and 2000 counted visits a day, no lists. Honeypot field in the forms. The switches `messagesOpen` and `formsOpen` close the forms at once (RB-13). Static pages stay up. **Residual risk:** rules cannot limit by IP, so a deliberate attack can stop forms and tracking until the daily reset |
| T19 | Someone guesses a repair on the tracking page | The id is a hash of the WO number **and** a contact, and documents cannot be listed. **Accepted risk:** whoever already knows a client's phone or e-mail can try WO numbers. They would see the state, the dates and the device type, never the name, the fault or the price |
| T20 | Malicious or false text in a request or review | Size limits in the rules and the schema, shown as plain text only. Reviews need a single-use 128-bit link and appear only after moderation and a new publication |

## 3. Secrets inventory

| Secret | Stored in | Used by | Rotation |
|---|---|---|---|
| `BOT_EMAIL` / `BOT_PASSWORD` | GitHub Secrets (environment `production`, plus a separate one for `dev`) | `update-quotes`, `publish-catalog`, `daily-push` | Every 12 months or on suspicion (RB-04) |
| Hosting deploys: **no stored secret**. Service account `hosting-deployer` (role *Firebase Hosting Admin* only) through Workload Identity Federation ([ADR-0014](adr/0014-keyless-hosting-deploys.md)) | — | `deploy`, `publish-catalog` | Nothing to rotate |
| Site deploys (`castros-site`): **no stored secret**. Its own `hosting-deployer`, in the public project, cannot reach the Hub | — | `deploy` in castros-site | Nothing to rotate |
| `VAPID_PRIVATE_KEY` | GitHub Secrets | `daily-push` | When compromised (subscriptions must be renewed) |
| `ANDROID_KEYSTORE_B64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` | GitHub Secrets (in `castros-test`, `castros-finance` and `castros-tech`) + offline encrypted backup | Release builds | Never (losing it blocks updates). Backup verified yearly (RB-07) |
| Admin SDK key (`GOOGLE_APPLICATION_CREDENTIALS`) | Owner's PC, encrypted folder | `set-owner-claim`, `revoke-sessions`, `restore-backup` | Created when needed and **deleted after use**; never in CI |
| Backup passphrase | Owner's password manager | Backup encryption | Owner's choice. **No recovery** |

## 4. Privacy and GDPR (repair clients)

- **Lawful basis:** performance of the repair agreement (contact and device data needed to repair and return the device).
- **Minimisation:** name and phone only. Email, notes and serial number are optional.
- **Retention:** anonymisation of clients with no WO for more than 5 years. A manual action in the Hub lists the candidates, and the owner confirms. Anonymised data cannot be re-identified. Aggregated statistics are kept.
- **Information to clients:** the intake receipt includes a short privacy notice ("dados usados apenas para esta reparação e contacto relacionado").
- **Rights:** access and erasure are handled manually by the owner (export the client's WOs as PDF, or anonymise the client).
- **Device unlock codes:** kept on the device record for later interventions (hobby scope, T17); deleted on request or on anonymisation. A business would not keep them (paper note destroyed at delivery).
- **Device-under-test data:** never collected (T10).
- **Receipts of the owner (Finance):** read on the phone with ML Kit. The image, the QR and the text are never sent to Google, but the libraries send it [performance and utilisation metrics](https://developers.google.com/ml-kit/terms), a trade-off accepted by the owner ([receipt scan](https://github.com/castros-labs/castros-finance/blob/main/docs/04-domain/receipt-scan.md#6-privacy), [ADR-0012](adr/0012-on-device-receipt-reading.md)).
- **Public site:** no cookies, no storage in the browser, no third-party scripts. Messages and quote requests are kept for 90 days, on the basis of the visitor's own request and consent, and read only in the Hub, with no copy in the browser or in the backups. Messages are the only client data before the final test ([ADR-0016](adr/0016-contact-messages-before-final-test.md)). Reviews are published with consent, under a short name, and withdrawn on request (RB-13). Tracking documents hold no name or contact, only a hash, and are deleted on anonymisation. The privacy page names the controller and the terms.

## 5. Supply chain

- Dependabot (npm, pub, GitHub Actions) with weekly grouped PRs. CodeQL for JavaScript/TypeScript on the Hub.
- Lockfiles committed (`package-lock.json`, `pubspec.lock`).
- Flutter plugins are reviewed before adoption: maintenance status, permissions declared in the manifest.

## 6. Incident checklist (short)

1. **Contain:** run `revoke-sessions` (RB-03) and rotate the CI credentials (RB-04).
2. **Assess:** read `audit/` and the Firestore usage graphs, and check the GitHub Actions logs.
3. **Recover:** restore from the latest clean backup into `castros-labs-dev`, compare, then decide (RB-05).
4. **Learn:** write a short post-mortem in `docs/06-operations/` and, if a decision changed, an ADR.
