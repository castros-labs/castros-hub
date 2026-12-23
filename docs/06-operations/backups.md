# Backups

> Flow and diagrams: [seq-backup-restore.md](../04-flows/seq-backup-restore.md) · Decision: [ADR-0008](../adr/0008-client-side-backups.md) · Requirements: RF-HUB-33…37, RNF-30.

## Policy

| Item | Value |
|---|---|
| What | Every owner collection: `finance/**`, `tech/**`, `testCatalog/**`, `bridge/**`, `notifications/main/schedule`, `audit/**`, `system/**` |
| What not | `finance/main/writes` (receipts of batches, of no use after a restore), push subscriptions, local upload queues, Drive binaries (already in Drive, which has its own trash and versioning) |
| How | JSON with type tags → gzip → optional AES-GCM-256 (PBKDF2-SHA256, 600 000 iterations) |
| Public project (from S1) | A second file, `YYYY-MM-DD-public.json.gz[.enc]`, same format: `site/**`, `gallery`, `reviewInvites`, `reviews`, `siteStats`. **Not** `messages` or `leads` (deleted after 90 days, a copy would outlive the promise) nor `publicTracking` (rebuilt from the work orders) |
| Where | `Google Drive / Castro's Labs / Backups / YYYY-MM-DD.json.gz[.enc]` |
| When | Automatically when the Hub opens and the last backup is older than 7 days, plus "Backup agora" |
| Retention | 8 weekly + 12 monthly |
| RPO / RTO | ≤ 7 days / ≤ 4 h |
| Verification | "Verificar backup" in the Hub (dry run). Full restore drill **every quarter** (RB-05) |

## File format

```
Plain:      gzip( JSON )
Encrypted:  "CLB1" (4 bytes) | salt (16) | iv (12) | AES-GCM( gzip( JSON ) ) incl. 16-byte tag
JSON:       {
              "header": { "format": "castros-backup", "schemaVersion": 1,
                          "createdAt": "2026-11-25T18:00:00Z", "project": "castros-labs-prod",
                          "counts": { "finance/main/transactions": 2412, … } },
              "documents": [ { "path": "finance/main/accounts/abc", "data": { …, "createdAt": { "__ts": "2026-01-02T10:00:00Z" } } }, … ]
            }
Bytes:      { "__bytes": "<base64>" } (photos of the site)
```

## Size estimate

About 3 000 documents per year at ~0.6 KB is roughly 2 MB of JSON, and **~300–400 KB gzipped** per backup. With 20 files kept, that is under 10 MB of Drive.

## Encryption warning (shown in the UI)

> "A frase-passe não é guardada em lado nenhum. Se a perderes, os backups cifrados ficam **irrecuperáveis**. Guarda-a no teu gestor de passwords."
