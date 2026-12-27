# Flow — Google Drive upload with local queue

> Files never go to Firestore and Cloud Storage is not available on Spark ([ADR-0004](../adr/0004-google-drive-file-storage.md)). Uploads go from the client to the owner's Drive with scope `drive.file`, through a **persistent local queue** that survives offline periods and restarts.

## Sequence — Android (castros-finance / castros-tech)

The queue, the worker and the Drive calls are shared: `castros_core/lib/src/drive`. The app gives an `UploadTarget`, which knows where a file is referenced. The diagram has a receipt of Finance; the photos and PDFs of a repair (`workOrders/{id}/photos` and `/documents` → `Tech/WO/{woNumber}`) and the invoices of its suppliers (`invoices/{id}` → the folder of the WO, `Tech/Stock/{year}` or `Tech/Consumiveis/{year}`) follow the same steps, one queue item per file.

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant APP as Flutter app
  participant Q as Upload queue (Drift)
  participant WM as WorkManager
  participant GS as Google Play services
  participant D as Drive API v3
  participant FS as Firestore

  O->>APP: Save an expense with a scanned receipt
  APP->>APP: Compress the pages, strip EXIF, one PDF
  APP->>FS: transactions/{id} with receiptPending = true (one write)
  APP->>Q: insert {file, sha256, target: transactions/{id}, folder: Finance/Receipts/2026/12, state: queued}
  APP->>WM: registerOneOffTask("castros.uploads", REPLACE, constraint: CONNECTED)
  opt First file ever
    APP->>GS: ask for drive.file (Google's window)
  end

  WM->>Q: run worker (with the app open or closed): items that are due
  WM->>GS: token for drive.file, without a window
  alt No permission
    WM->>Q: issue = authorization (not an attempt, UI: "Autorizar o Google Drive")
  end
  WM->>FS: read system/settings.driveFolders.byPath["Finance/Receipts/2026/12"]
  opt No id, 404 or in the trash: from the top, level by level
    WM->>D: files.generateIds
    WM->>FS: transaction: reserve the id, unless another device already did
    WM->>D: files.create (folder with that id, 409 = it exists)
  end
  WM->>D: files.list (parent = folder, appProperties.sha256 = hash, not in the trash)
  alt Same file already uploaded
    D-->>WM: existing file → reuse fileId
  else New file
    WM->>D: files.generateIds, kept in the queue item
    WM->>D: files.create (multipart, with that id, 409 = the answer was lost before)
    D-->>WM: {id, webViewLink}
  end
  WM->>FS: transactions/{id} {receipt: DriveFileRef, receiptPending: deleted}, wait for the server
  WM->>Q: delete the item and its file
  opt Failure (5xx / network / 429)
    WM->>Q: attempts++, backoff 30 s · 2^n (max 5)
    WM->>Q: after 5 attempts, or refused (4xx) → state failed (UI: "Repetir" / "Descartar")
  end
```

## Sequence — PWA with a queue (Hub, also on iPhone, from R2)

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

**In R1** the Hub has the access, the folders and the calls (`src/core/drive`) and no queue: the backup and the receipts are sent at once, straight from a click and only with a connection.

- Google's script is loaded when the page that needs it opens, not at the click: browsers only open a window right after a gesture.
- The token is asked for with the e-mail of the session, and the account is checked (`about.get`): with another account the stored folder ids would not exist.
- After an upload, the SHA-256 that Drive has is compared with the one that was sent.
- A receipt (`src/features/finance/receipts`, `data/receiptWrites.ts`) goes to the Drive first and is referenced after: folder → same file already there, or upload → one Firestore transaction. If another device gave the transaction a receipt meanwhile, or deleted it, the reference is refused and the file goes to the trash, unless something uses it. After a lost connection the file stays, and the next attempt finds it by its hash.
- Removing checks that the Drive answers before it takes the reference out, so that a file is not left behind.

## State — queue item

```mermaid
stateDiagram-v2
  [*] --> blocked: target WO still provisional
  [*] --> queued
  blocked --> queued: final WO number assigned
  queued --> uploading: worker / user gesture
  queued --> queued: no permission (waits for the owner, not an attempt)
  uploading --> done: Drive OK + Firestore ref written
  uploading --> queued: transient error (fewer than 5 attempts)
  uploading --> failed: attempts = 5 or 4xx (not 429)
  failed --> queued: "Repetir"
  failed --> [*]: "Descartar" (local file deleted)
  done --> [*]
```

## Notes

- **Every step can be repeated.** Android stops the worker when it wants, so the ids of files and folders are chosen before they are created: a second attempt finds the first (409) instead of making a copy. `uploading` is not stored on Android: an item is `queued` until it is done.
- **One sender.** Everything goes through one unique WorkManager task, also with the app open, and the videos through another. A new file replaces a task that is waiting for its backoff.
- **A file is never thrown away because its document is missing:** recorded offline, the transaction may still be on its way. That counts as a failed attempt. The file goes to the trash only when the item was discarded, or when the document no longer waits for it.
- **Provisional number (RF-HUB-18):** the files of such a WO are `blocked`, with no folder. The phone that has them releases them when it sees the final number: a photo or an invoice gets its folder and name, a PDF is made again and only the new version goes. If the WO no longer exists on the server, they are thrown away.
- **Removing** a file queues a `trash` item: `files.update {trashed: true}`, unless another document uses the same `fileId`. Google deletes it for good after 30 days.
- **Where the queue is (Android):** the `no_backup` folder of the app, one database per environment. The apps also turn Android backups off. Signing out empties the queue, after a warning with the number of files that are lost.
- Multipart uploads take up to 5 MB. Bigger files need the resumable upload, which only the videos use: both apps refuse a bigger PDF.
- Folder IDs are cached in `system/settings.driveFolders` and **never searched by name**. With `drive.file`, a folder created by another OAuth client would not be visible anyway.
- `appProperties.sha256` on each Drive file makes deduplication a single `files.list` query.
- Photos: max 20 per WO (`photoCount`, enforced by rules).
- Paper invoices: `pdfOfPhotos` of `castros_core` makes one PDF of the photos, upright and without EXIF. The same photos always give the same file, so the Drive keeps it once.
- The token is **never stored in Firestore**. On Android, the Google Play services authorisation API refreshes it. On the web, GIS gives a 1-hour token in memory.

## Videos (warranty claims of castro's tech)

Videos are not compressed and are limited to 200 MB each and 5 per WO (RF-HUB-40, RF-TECH-80). They belong to a claim (`tech/main/claims/{partId}.videos.{id}`) and go to `Tech/WO/{woNumber}`.

```mermaid
sequenceDiagram
  autonumber
  participant APP as castro's tech
  participant Q as Upload queue (Drift)
  participant WM as WorkManager
  participant D as Drive API v3
  participant FS as Firestore

  APP->>APP: copyVideo: same picture and sound, without place, date or phone
  APP->>FS: claims/{partId}.videos.{id} without file
  APP->>Q: move the copy to the queue (never read whole into memory)
  APP->>WM: task of the videos (constraint: UNMETERED, or CONNECTED if this phone allows mobile data)
  WM->>D: same file already there? (as for any file)
  WM->>D: files.create (uploadType=resumable, chosen id) → session
  WM->>Q: keep the session
  loop pieces of 4 MB
    WM->>D: PUT Content-Range
    D-->>WM: 308 and how much it has, or the file
    WM->>Q: keep how much was sent
  end
  opt Stopped: no Wi-Fi, app killed, Android ended the task
    WM->>D: ask the session how much it has, and go on from there
    Note over WM,D: The session expired (404/410): a new one, from the start
  end
  WM->>FS: videos.{id}.file = DriveFileRef
```

- **A task of their own**, so that the photos never wait for a video. Android ends long tasks; the next one goes on from the last piece.
- **Attempts:** only the ones that send nothing count, because a long video can lose the connection many times.
- **Wi-Fi only** is a choice of each phone, kept in its preferences: the data plan is of the phone, not of the owner's account.
- **Not sent yet:** the phone that has it can already play and share it. After it is sent the local copy goes and the video opens in the Drive.
- **When Android retries** is up to Android. Opening the app goes on at once.
- A form that is left without saving deletes its copies.
