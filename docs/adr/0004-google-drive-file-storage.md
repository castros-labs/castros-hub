# ADR-0004 — Google Drive (`drive.file`) as the only file store

- Status: Accepted
- Date: 2026-11-25

## Context

The system stores warranty invoices, WO photos (up to 20 per WO), generated PDFs and backups. Cloud Storage for Firebase is no longer available on Spark ([ADR-0001](0001-zero-cost-platform.md)). The owner has a Google One plan with 5 TB.

## Decision

- Files are uploaded **from the clients directly to the owner's Google Drive**, with the OAuth scope **`drive.file`** only. The apps can access only the files they created.
- The OAuth consent screen is set to **"In production"**. In "Testing" mode, authorisations expire after 7 days. `drive.file` is a non-sensitive scope and needs no Google verification.
- Folder layout: `Castro's Labs/Finance/Warranties/{year}/`, `Castro's Labs/Tech/WO/{woNumber}/`, `Castro's Labs/Backups/`. Folder IDs are cached in `system/settings.driveFolders`.
- Firestore stores only a `DriveFileRef` (`fileId`, `webViewLink`, `mimeType`, `sha256`, `name`, `sizeBytes`, `uploadedAt`).
- Images are compressed on the device (≤ 1600 px, JPEG q80, no GPS EXIF). Deduplication uses `appProperties.sha256`.
- A **persistent local upload queue** handles offline use (WorkManager on Android; a manual "Enviar pendentes (n)" button on the PWA).

## Consequences

**Positive**

- 0 €, large capacity, and the files can be browsed and shared outside the apps.
- `drive.file` limits the impact of any token leak.

**Negative**

- More client-side logic (queue, retries, token refresh, folder recovery).
- On the web, token renewal needs a user gesture (no background uploads on iOS).
- Files uploaded by older tools (Google Forms) are not reachable. This does not matter, because no data is migrated.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Cloud Storage for Firebase | Requires Blaze |
| Base64 inside Firestore | 1 MiB document limit; wastes quota |
| Full `drive` scope | Restricted scope requiring a security assessment; excessive access |
