# Flow — Backup and restore

> Firestore managed export needs billing, and the bot is deliberately not allowed to read `finance/` or `tech/`. Backups therefore run **in the Hub, with the owner identity**, and are stored in the owner's Drive ([ADR-0008](../adr/0008-client-side-backups.md)).

> **State (R1):** the owner starts it ("Guardar no Drive" or "Descarregar"), without encryption or retention. The automatic start, the passphrase and the retention arrive in R5.

## Sequence — backup

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant HUB as Hub (main thread)
  participant W as Backup Web Worker
  participant FS as Firestore
  participant D as Google Drive

  O->>HUB: "Guardar no Drive" or "Descarregar" (R5: open the Hub, lastBackupAt older than 7 days)
  alt Requested or due
    opt To Drive
      HUB->>D: token for drive.file (Google's window the first time), check that it is the same account
    end
    loop Until nothing changed meanwhile (at most 3 times)
      HUB->>FS: page through finance/**, tech/**, testCatalog/**, bridge/**, notifications/main/schedule, audit/**, system/** (500 docs per page)
      HUB->>FS: accounts, summaries, statements and entities again: same as at the start?
    end
    HUB->>W: documents with type tags (Timestamp, refs)
    W->>W: JSON with header {schemaVersion, createdAt, project, counts}
    W->>W: gzip (CompressionStream)
    opt Encryption enabled
      HUB-->>O: Ask passphrase (never stored)
      W->>W: key = PBKDF2-SHA256(pass, salt16, 600000) → AES-GCM-256 (iv12)
      W->>W: file = magic "CLB1" | salt | iv | ciphertext
    end
    W-->>HUB: bytes + SHA-256
    alt To Drive
      HUB->>D: upload Backups/2026-11-25-1800.json.gz(.enc), up to 5 MB
      HUB->>HUB: SHA-256 in Drive = SHA-256 sent?
      HUB->>FS: system/settings {lastBackupAt, lastBackupFile}
      HUB->>HUB: R5: apply retention (activity below)
    else Download
      HUB-->>O: file
      HUB->>FS: system/settings {lastDownloadAt}
    end
    HUB-->>O: "Cópia guardada · 1 234 documentos · 380 KB"
  end
```

The reads run in the page, because a worker would need a session of its own; they do not hold the page. Push subscriptions and the local upload queue are **not** backed up. They are device-specific and get recreated.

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

  O->>HUB: Definições → "Verificar uma cópia"
  HUB->>D: download chosen file (or one from the computer)
  HUB->>HUB: decrypt (passphrase, R5) → gunzip → validate header → count docs per collection
  HUB-->>O: Report OK / mismatch (no writes)

  O->>PC: restore-backup.ts --file 2026-11-25-1800.json.gz --project castros-labs-dev
  PC->>PC: decrypt (R5) → gunzip → validate schemaVersion and counts
  PC->>FS: any collection besides audit and system?
  alt Target not empty
    PC-->>O: Abort (only empty projects)
  end
  PC->>FS: BulkWriter, preserving IDs and Timestamps
  PC->>FS: count documents per collection
  PC->>FS: audit entry {app: script, action: restore}
  PC-->>O: Report documents per collection vs header counts
```

A quarterly restore drill into `castros-labs-dev` is described in [runbook RB-05](../06-operations/runbooks.md#rb-05--quarterly-restore-drill).
