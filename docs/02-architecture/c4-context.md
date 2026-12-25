# C4 — Level 1: System Context

> Who uses castros-labs and which external systems it depends on. The C4 diagrams use Mermaid's experimental C4 syntax; a plain flowchart with the same content follows for readability.

```mermaid
C4Context
  title System Context — castros-labs

  Person(owner, "Owner", "Single user. Manages personal finance and the repair hobby from Android and any browser.")
  Person_Ext(client, "Repair client", "Brings devices for repair. Receives PDFs. Uses only the public site, without an account.")

  Enterprise_Boundary(labs, "castros-labs") {
    System(hub, "castro's hub", "Web backoffice (PWA): Finance, Tech and Test modules. Hosts the public /check site.")
    System(fin, "castros-finance", "Android app: personal finance, investments, warranties, alerts.")
    System(tech, "Castro's Tech", "Android app: repair work orders, parts, stock, isolated accounting.")
    System(site, "Public site", "castrosfix.pt: prices, quote requests, repair tracking, reviews.")
    System(test, "Castro's Test", "Android APK + /check web. Offline diagnostics, no auth, no telemetry.")
  }

  System_Ext(firebase, "Firebase (Spark)", "Auth, Cloud Firestore, Hosting. 0 euros/month.")
  System_Ext(fbpublic, "Firebase, public project (Spark)", "Site content, requests, tracking, reviews. Isolated from the private project.")
  System_Ext(drive, "Google Drive", "Owner's Drive. Invoices, photos, PDFs, backups (scope drive.file).")
  System_Ext(github, "GitHub", "Public repos, Actions (CI/CD + cron), Releases (APK).")
  System_Ext(quotes, "Quote providers", "Yahoo Finance (unofficial) + fallback source.")
  System_Ext(push, "Web Push services", "Apple / Google / Mozilla push endpoints.")

  Rel(owner, hub, "Uses", "HTTPS")
  Rel(owner, fin, "Uses", "Android")
  Rel(owner, tech, "Uses", "Android")
  Rel(owner, test, "Runs on client devices", "APK / browser")
  Rel(client, site, "Uses", "HTTPS")
  Rel(site, fbpublic, "Creates requests and reviews, reads one repair", "HTTPS, no account")
  Rel(hub, fbpublic, "Edits and publishes the site", "Firebase SDK")
  Rel(tech, fbpublic, "Requests, tracking, invites", "Firebase SDK")
  Rel(tech, client, "Shares PDFs with", "WhatsApp / email")
  Rel(hub, firebase, "Reads/writes", "Firebase SDK")
  Rel(fin, firebase, "Reads/writes", "Firebase SDK")
  Rel(tech, firebase, "Reads/writes", "Firebase SDK")
  Rel(test, firebase, "Downloads public catalog", "HTTPS (Hosting only)")
  Rel(test, tech, "Hands report over", "QR code, offline")
  Rel(hub, drive, "Uploads/reads files", "Drive API v3")
  Rel(fin, drive, "Uploads invoices", "Drive API v3")
  Rel(tech, drive, "Uploads photos/PDFs", "Drive API v3")
  Rel(github, firebase, "Quotes, catalog export, deploy", "bot user + Hosting SA")
  Rel(github, quotes, "Fetches daily prices", "HTTPS")
  Rel(github, push, "Sends generic notifications", "Web Push / VAPID")

  UpdateLayoutConfig($c4ShapeInRow="4", $c4BoundaryInRow="1")
```

## Readable view

```mermaid
flowchart TB
  owner(["👤 Owner"])
  client(["👤 Repair client"])

  subgraph labs["castros-labs"]
    hub["castro's hub<br/><i>PWA backoffice + /check</i>"]
    fin["castros-finance<br/><i>Android</i>"]
    tech["Castro's Tech<br/><i>Android</i>"]
    test["Castro's Test<br/><i>APK + /check, no auth</i>"]
    site["Public site<br/><i>castrosfix.pt, no auth</i>"]
  end

  firebase[("Firebase Spark<br/>Auth · Firestore · Hosting")]
  fbpublic[("Firebase Spark<br/>public project")]
  drive[("Google Drive<br/>drive.file")]
  gh["GitHub<br/>Actions · Releases"]
  quotes["Quote providers"]
  push["Web Push services"]

  owner --> hub & fin & tech
  owner -. runs on client device .-> test
  tech -- PDF via WhatsApp/email --> client
  client --> site
  site --> fbpublic
  hub & tech <--> fbpublic
  hub & fin & tech <--> firebase
  hub & fin & tech --> drive
  test -- "catalog JSON (read-only)" --> firebase
  test -. QR code .-> tech
  gh --> firebase
  gh --> quotes
  gh --> push
```

## Elements

| Element | Type | Responsibility | Trust |
|---|---|---|---|
| Owner | Person | Only authenticated human user | Trusted (claim `owner`) |
| Repair client | External person | Receives PDFs; owns the device under test; uses the public site | Untrusted, never authenticated |
| castro's hub | Internal system | Backoffice for every module, publishes the catalog, backups, audit view | Runs with owner identity |
| castros-finance | Internal system | Personal money | Owner identity, biometric lock |
| Castro's Tech | Internal system | Repair business-like hobby | Owner identity, optional biometric lock |
| Castro's Test | Internal system | Hardware diagnostics on untrusted client devices | **No identity**. Only public read-only HTTP |
| Public site | Internal system | Static pages; forms and tracking without an account | **No identity**. Everything it sends is untrusted input |
| Firebase | External | Auth, data, static hosting. Two isolated projects: private and public | Google-managed |
| Google Drive | External | Binary storage | Owner's account |
| GitHub | External | Code, CI/CD, scheduled jobs | Restricted credentials only ([ADR-0006](../adr/0006-least-privilege-automation.md)) |
| Quote providers | External | Market prices | Untrusted input, validated before writing |
| Web Push services | External | Delivery of generic notifications | Receive no personal data |

## Trust boundaries

1. **Client device ↔ ecosystem.** Castro's Test never receives credentials or private data. Data crosses this boundary only as (a) the public catalog download and (b) the QR read **by the owner** with Castro's Tech or the Hub. See [ADR-0005](../adr/0005-offline-qr-diagnostics-transport.md).
2. **GitHub Actions ↔ Firestore.** CI holds a rules-restricted `bot` user and a Hosting-only service account. It has no Admin SDK key.
3. **Finance ↔ Tech.** Logical isolation inside one project. The only crossing is `bridge/` ([ADR-0003](../adr/0003-single-project-logical-isolation.md)).
4. **Visitors ↔ ecosystem.** Visitors only reach the public project, through its own rules. Requests and reviews are untrusted text: validated by the rules and by the schema, shown as plain text, and they enter the private project only when the owner converts them ([ADR-0015](../adr/0015-public-site-separate-project.md)).
