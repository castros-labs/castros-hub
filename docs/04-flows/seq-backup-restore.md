# Flow — Backup and restore

> Firestore managed export needs billing, and the bot is deliberately not allowed to read `finance/` or `tech/`. Backups therefore run **in the Hub, with the owner identity**, and are stored in the owner's Drive ([ADR-0008](../adr/0008-client-side-backups.md)).

## Sequence — automatic weekly backup

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant HUB as Hub (main thread)
  participant W as Backup Web Worker
  participant FS as Firestore
  participant D as Google Drive

  O->>HUB: Open Hub
  HUB->>FS: get system/settings.lastBackupAt
  alt lastBackupAt older than 7 days (or "Backup agora")
    HUB->>W: start(collections, encryption?)
    W->>FS: page through finance/**, tech/**, testCatalog/**, bridge/**, notifications/main/schedule, audit/**, system/** (500 docs per page)
    W->>W: Serialise with type tags (Timestamp, refs), header {schemaVersion, createdAt, counts}
    W->>W: gzip (CompressionStream)
    opt Encryption enabled
      HUB-->>O: Ask passphrase (never stored)
      W->>W: key = PBKDF2-SHA256(pass, salt16, 600000) → AES-GCM-256 (iv12)
      W->>W: file = magic "CLB1" | salt | iv | ciphertext
    end
    W-->>HUB: blob + stats
    HUB->>D: upload Backups/2026-11-25.json.gz(.enc) (resumable if > 5 MB)
    HUB->>FS: system/settings {lastBackupAt, lastBackupFile}
    HUB->>HUB: Apply retention (activity below)
    HUB-->>O: Toast "Backup concluído · 1 234 documentos · 380 KB"
  end
```

Push subscriptions and the local upload queue are **not** backed up. They are device-specific and get recreated.

## Activity — retention (8 weekly + 12 monthly)

```mermaid
flowchart TD
  A([List Backups/ files created by the Hub]) --> B[Sort by date, newest first]
  B --> C[Keep the newest 8 → weekly set]
  C --> D[For each of the last 12 months<br/>keep the oldest file of that month → monthly set]
  D --> E{File in weekly ∪ monthly?}
  E -- yes --> F[Keep]
  E -- no --> G[Delete from Drive]
  F --> H([Done])
  G --> H
```

## Sequence — verify in the Hub, restore with a local admin script

Restoring has to bypass the security rules: they deliberately forbid re-creating audit entries with past dates, confirmed bridge events and catalog versions out of order. It therefore runs as a **local Admin SDK script** on the owner's PC, like the other admin scripts. The Hub only verifies the backup.

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant HUB as Hub
  participant D as Google Drive
  participant PC as Owner PC (restore-backup.ts, Admin SDK)
  participant FS as Firestore (empty target project)

  O->>HUB: Settings → "Verificar backup"
  HUB->>D: download chosen file
  HUB->>HUB: decrypt (passphrase) → gunzip → validate header → count docs per collection
  HUB-->>O: Report OK / mismatch (no writes)

  O->>PC: restore-backup.ts --file 2026-11-25.json.gz.enc --project castros-labs-dev
  PC->>FS: count documents in finance/main/accounts and tech/main/workOrders
  alt Target not empty
    PC-->>O: Abort (only empty projects)
  end
  PC->>PC: decrypt → gunzip → validate schemaVersion
  PC->>FS: BulkWriter: parents first, preserving IDs and Timestamps
  PC->>FS: audit entry {app: script, action: restore}
  PC-->>O: Report documents per collection vs header counts
```

A quarterly restore drill into `castros-labs-dev` is described in [runbook RB-05](../06-operations/runbooks.md#rb-05--quarterly-restore-drill).
