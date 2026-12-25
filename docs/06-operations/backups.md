# Backups

> Flow and diagrams: [seq-backup-restore.md](../04-flows/seq-backup-restore.md) · Decision: [ADR-0008](../adr/0008-client-side-backups.md) · Requirements: RF-HUB-33…37, RNF-30.

## Policy

| Item | Value |
|---|---|
| What | Every owner collection: `finance/**`, `tech/**`, `testCatalog/**`, `bridge/**`, `notifications/main/schedule`, `audit/**`, `system/**` |
| What not | `finance/main/writes` (receipts of batches, of no use after a restore), push subscriptions, local upload queues, Drive binaries (already in Drive, which has its own trash and versioning) |
| How | Read from the server, never from the local copy → JSON with type tags → gzip → optional AES-GCM-256 (PBKDF2-SHA256, 600 000 iterations; R5) |
| Public project (from S1) | A second file, `YYYY-MM-DD-public.json.gz[.enc]`, same format: `site/**`, `gallery`, `reviewInvites`, `reviews`, `siteStats`. **Not** `messages` or `leads` (deleted after 90 days, a copy would outlive the promise) nor `publicTracking` (rebuilt from the work orders) |
| Where | `Google Drive / castro's labs / Backups / YYYY-MM-DD-HHmm.json.gz[.enc]` (Lisbon time), or a download to the owner's computer |
| When | "Guardar no Drive" and "Descarregar" in the Hub (Definições → Cópia de segurança). From R5, also automatically when the Hub opens and the last backup in Drive is older than 7 days |
| Reminder | "Hoje" warns when there is no backup, in Drive or downloaded, for more than 7 days |
| Retention | 8 weekly + 12 monthly, from R5. Until then nothing is deleted |
| RPO / RTO | ≤ 7 days / ≤ 4 h |
| Verification | "Verificar uma cópia" in the Hub (dry run). Full restore drill **every quarter** (RB-05) |

## What the Hub reads

A browser cannot ask Firestore which collections exist. They are listed in [`src/domain/backup/collections.ts`](../../src/domain/backup/collections.ts): **a new collection has to be added there**, in the same PR as its rules. The restore script warns about a collection that the list does not have.

- `testCatalog/stats/months` is read month by month, because the rules only let each document be read by its id.
- Accounts, summaries, card statements and entities are read first and again at the end. If they changed, the copy would mix balances and transactions of different moments, so it starts again. After three attempts it fails and saves nothing.
- Cost: one read per document, plus those collections twice and one read for each empty collection.
- A value that the format does not have (such as a `GeoPoint`) makes the backup fail, instead of being lost.

## File format

```
Plain:      gzip( JSON )
Encrypted:  "CLB1" (4 bytes) | salt (16) | iv (12) | AES-GCM( gzip( JSON ) ) incl. 16-byte tag
JSON:       {
              "header": { "format": "castros-backup", "schemaVersion": 1,
                          "createdAt": "2026-11-25T18:00:00Z", "project": "castros-labs-prod",
                          "counts": { "finance/main/transactions": 2412, … } },
              "documents": [ { "path": "finance/main/accounts/abc", "data": { …, "createdAt": { "__ts": "2026-01-02T10:00:00.123456Z" } } }, … ]
            }
References: { "__ref": "finance/main/accounts/abc" }
Bytes:      { "__bytes": "<base64>" } (photos of the site)
```

`counts` also has the empty collections, with 0. `*` stands for the parent document in nested ones: `finance/main/pprPlans/*/events`.

**What a restore changes on purpose:** `finance/main.lastDeletionAt` gets the current time, so that phones and browsers read everything again. In another project, `driveFolders`, `lastBackupAt`, `lastBackupFile` and `lastDownloadAt` are left out: they belong to the project of the backup.

## Size estimate

About 3 000 documents per year at ~0.6 KB is roughly 2 MB of JSON, and **~300–400 KB gzipped** per backup. With 20 files kept, that is under 10 MB of Drive.

## Until encryption arrives (R5)

Whoever has the file reads everything. The Hub says so before a download. The device unlock codes of Tech (R2) go into the backup too: decide then whether encryption has to come first.

## Encryption warning (shown in the UI)

> "A frase-passe não é guardada em lado nenhum. Se a perderes, os backups cifrados ficam **irrecuperáveis**. Guarda-a no teu gestor de passwords."
