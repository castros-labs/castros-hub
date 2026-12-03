# Flow — Test catalog publication

> The owner edits the catalog in the Hub (Test module). Devices under test never touch Firestore. They download **static JSON** from the `castros-check` Hosting site. Contract: [`test-catalog.schema.json`](../../contracts/test-catalog.schema.json).

## Sequence

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant HUB as Hub (Test module)
  participant FS as Firestore
  participant GH as GitHub Actions (publish-catalog)
  participant REL as GitHub Releases (castros-test)
  participant H as Hosting castros-check
  participant CT as Castro's Test / check web

  O->>HUB: Edit tests / profiles / checklists (testCatalog/draft/**)
  O->>HUB: "Publicar versão"
  HUB->>HUB: Build snapshot: tests[] by permanent index (new codes appended, retired ones kept), profiles[], checksum = sha256(canonical)
  HUB->>HUB: Validate against test-catalog.schema.json + invariants
  HUB->>FS: runTransaction: read published.latestVersion (n−1)<br/>create versions/{n} + update published {latestVersion: n}<br/>+ audit entry "catalogPublish"
  HUB-->>O: "Versão n publicada no Firestore. Disponível nos dispositivos na próxima execução (≤ 1 h)."
  opt Publish now
    O->>HUB: "Publicar agora"
    HUB-->>O: Open github.com/castros-labs/castros-hub/actions/workflows/publish-catalog.yml
    O->>GH: Run workflow (manual dispatch)
  end

  Note over GH: cron "17 * * * *" + workflow_dispatch
  GH->>FS: sign in as bot · list testCatalog/published/versions/*
  GH->>GH: Write catalog-v1..n.json, catalog-latest.json (= v n)
  GH->>REL: Download latest castros-test.apk + read its version
  GH->>GH: Build /check (Vite) + version.json {apkVersion, apkUrl, apkSha256, latestCatalog}
  GH->>GH: Hash the whole site bundle
  alt Hash equals last deployed (stored as Actions cache)
    GH-->>GH: Skip deploy
  else Changed
    GH->>H: firebase deploy --only hosting:check (SA: Firebase Hosting Admin)
  end

  CT->>H: GET /catalog/catalog-latest.json (when online)
  H-->>CT: v n → cached for offline sessions
```

## Why a full rebuild?

Every Firebase Hosting deploy **replaces the whole site**. The job therefore always rebuilds everything: `/check`, every catalog version, the APK and `version.json`. A deploy that only pushed the new catalog would delete the older ones. Older versions stay available so that any QR (with any `cv`) can still be resolved.

## Hosting layout (`castros-check`)

```
/check/                       → /check web app (SPA)
/catalog/catalog-v1.json      → immutable (Cache-Control: immutable)
/catalog/catalog-v2.json
/catalog/catalog-latest.json  → no-cache
/version.json                 → no-cache  {apkVersion, apkUrl, apkSha256, latestCatalog}
/downloads/castros-test.apk   → /apk redirects here
```
