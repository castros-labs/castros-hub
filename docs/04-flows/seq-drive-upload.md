# Flow — Google Drive upload with local queue

> Files never go to Firestore and Cloud Storage is not available on Spark ([ADR-0004](../adr/0004-google-drive-file-storage.md)). Uploads go from the client to the owner's Drive with scope `drive.file`, through a **persistent local queue** that survives offline periods and restarts.

## Sequence — Android (castros-finance / Castro's Tech)

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant APP as Flutter app
  participant Q as Upload queue (Drift)
  participant WM as WorkManager
  participant GS as google_sign_in
  participant D as Drive API v3
  participant FS as Firestore

  O->>APP: Attach invoice photo (warranty "anexar fatura" checked)
  APP->>APP: Compress (≤ 1600 px, JPEG q80), strip EXIF GPS, sha256
  APP->>Q: insert {localPath, sha256, target: warranties/{id}.invoice, folderKey: warranties/2026, state: queued}
  APP->>FS: warranties/{id}.invoicePending = true
  APP->>WM: enqueueUniqueWork("drive-upload", constraint: CONNECTED)

  WM->>APP: run worker (when network available, even if app closed)
  APP->>Q: next queued item → state uploading
  APP->>GS: authorizationClient: access token for drive.file (silent)
  GS-->>APP: token (refreshed if expired)
  APP->>FS: read system/settings.driveFolders.warrantiesByYear["2026"]
  alt Folder id missing or 404
    APP->>D: files.create (folder) under Finance/Warranties
    APP->>FS: save folder id
  end
  APP->>D: files.list (parent = folder, appProperties.sha256 = hash)
  alt Same file already uploaded
    D-->>APP: existing file → reuse fileId
  else New file
    APP->>D: files.create (multipart for images and PDFs, resumable for videos over 5 MB, appProperties.sha256)
    D-->>APP: {id, webViewLink, mimeType, size}
  end
  APP->>FS: warranties/{id} {invoice: DriveFileRef, invoicePending: false}
  APP->>Q: state done → delete local temp file
  opt Failure (5xx / network / 429)
    APP->>Q: attempts++ , state queued, backoff 30 s · 2^n (max 5)
    APP->>Q: after 5 attempts → state failed (UI: "Repetir" / "Descartar")
  end
```

## Sequence — PWA (Hub, also on iPhone)

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant HUB as Hub PWA
  participant IDB as IndexedDB queue
  participant GIS as Google Identity Services
  participant D as Drive API v3
  participant FS as Firestore

  O->>HUB: Attach photos to WO (offline)
  HUB->>HUB: Compress in a Web Worker (OffscreenCanvas), sha256 (SubtleCrypto)
  HUB->>IDB: put {blob, sha256, target, state: queued}
  HUB-->>O: Indicator "Enviar pendentes (3)"
  Note over HUB: No Background Sync in Safari, so nothing happens until the user acts
  O->>HUB: Tap "Enviar pendentes (3)" (user gesture)
  HUB->>GIS: tokenClient.requestAccessToken({prompt: ''})
  GIS-->>HUB: access token (popup allowed: user gesture)
  loop each queued item
    HUB->>D: dedupe by sha256 → create if new
    HUB->>FS: write DriveFileRef
    HUB->>IDB: delete item
  end
```

## State — queue item

```mermaid
stateDiagram-v2
  [*] --> blocked: target WO still provisional
  [*] --> queued
  blocked --> queued: final WO number assigned
  queued --> uploading: worker / user gesture
  uploading --> done: Drive OK + Firestore ref written
  uploading --> queued: transient error (fewer than 5 attempts)
  uploading --> failed: attempts = 5 or 4xx (not 429)
  failed --> queued: "Repetir"
  failed --> [*]: "Descartar" (local file deleted)
  done --> [*]
```

## Notes

- Folder IDs are cached in `system/settings.driveFolders` and **never searched by name**. With `drive.file`, a folder created by another OAuth client would not be visible anyway.
- `appProperties.sha256` on each Drive file makes deduplication a single `files.list` query.
- Photos: max 20 per WO (`photoCount`, enforced by rules).
- The token is **never stored in Firestore**. On Android, the Google Play services authorisation API refreshes it. On the web, GIS gives a 1-hour token in memory.

## Videos (Castro's Tech warranty claims)

Videos are not compressed. They use the Drive **resumable upload** (session URI kept in the queue item, so an interrupted upload continues from the last confirmed byte), run only on an unmetered network by default, and are limited to 200 MB each and 5 per WO (RF-HUB-40, RF-TECH-80).
