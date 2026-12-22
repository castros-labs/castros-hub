# Flow — Public site publication

> The owner edits the site in the Hub (Site module). Visitors get static pages from the Hosting site `castrosfix`. Decision: [ADR-0015](../adr/0015-public-site-separate-project.md) · Contract: [`site-content.schema.json`](../../contracts/site-content.schema.json) · Requirements: RF-HUB-44…48, 50, RF-SITE-12…15.

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant HUB as Hub (Site module)
  participant PUB as Firestore (public project)
  participant GH as GitHub Actions (castros-site)
  participant H as Hosting castrosfix

  O->>HUB: Edit texts, area, fees, prices, works, reviews
  HUB->>PUB: site/draft (owner only)
  O->>HUB: "Publicar site"
  HUB->>HUB: Build version n: draft + approved reviews, checksum = sha256(canonical)
  HUB->>HUB: Validate against site-content.schema.json
  HUB->>PUB: gallery/{id}.published = true for the photos in use
  HUB->>PUB: runTransaction: create site/published/versions/{n} + update site/published {latestVersion: n}
  HUB-->>O: "Versão n publicada. O site é atualizado na próxima execução (≤ 1 h)."
  opt Publish now
    O->>GH: Run workflow (manual dispatch)
  end

  Note over GH: cron "37 * * * *" + workflow_dispatch
  GH->>PUB: get site/published (no account)
  GH->>H: get version.json {siteVersion, commit}
  alt Same version and same commit already online
    GH-->>GH: Stop (one Firestore read)
  else Something changed
    GH->>PUB: get versions/{n} and its photos
    GH->>GH: Validate schema and checksum, build with Astro, write version.json
    GH->>H: firebase deploy --only hosting (OIDC, no key)
  end
```

## Rules

- **An invalid version never replaces the site**: when the schema, the checksum or a photo fails, the job fails and the last deploy stays online.
- **Withdrawing something published** (a client asks for a review or a photo to be removed): the Hub publishes a new version without it, deletes the document, and deletes the older versions, which are also publicly readable.
- **Every deploy replaces the whole site**, so the job always rebuilds everything.
- **No audit entry.** The versions are the record of what was published and when, and a removed review keeps its reason.
