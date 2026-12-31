# castros_core

Shared Flutter code for **castros-finance** and **castros-tech** ([ADR-0011](../../docs/adr/0011-shared-dart-packages.md)). castros-test never depends on it.

| Part | What it does |
|---|---|
| `bootstrapCastrosApp`, `CastrosApp` | Shared `main` and `MaterialApp.router`: Firebase, preferences, module theme, pt-PT, biometric lock and owner gate above the app's router |
| `CastrosFirebase` | Firebase init with Firestore offline persistence; Emulator Suite (`demo-castros`) with `USE_EMULATORS=true`; cache wipe |
| `OwnerSession`, `OwnerGate` | Google sign-in, owner claim gate, sign-out and revocation, as in the Hub ([seq-auth-session](../../docs/04-flows/seq-auth-session.md)). With the emulators, a test-account button signs in without OAuth |
| `BiometricGate`, `DeviceLock` | Fingerprint or device PIN at start and after 2 min in the background (RF-FIN-74, RF-TECH-59); the same question on demand, before turning the lock on |
| `SecureWindow` | `FLAG_SECURE` on or off (RF-FIN-75, RF-TECH-60) |
| `CastrosTheme`, `themeModeProvider` | Material 3, module colour, light / dark / system saved on the device |
| `PtFormat`, `CoreStrings` | pt-PT money (`-1 234,56 €`) and date formatting, shared texts |
| `EuroField` | Amount in euros that hands over `Money` |
| `ComingSoon`, `CoreSettingsSection`, `CenteredCard` | Shared widgets |
| `AsyncDocs`, `InvalidNotice`, `PendingIcon`, `FormScaffold` | A page over a collection (loading, failure, unreadable documents), the "Por sincronizar" icon, and a form with its button always in sight |
| `showMessage`, `showUndo`, `confirm`, `openLink` | Messages, "Desfazer" (`onExpired`: what can only be done when it is too late to undo), confirmation, and links opened by another app (WhatsApp, phone, Drive) |
| `alerts.dart` | `Alert`, `AlertScheduler`: pure Dart, for the rules of each app |
| `notifications.dart` | `LocalAlertScheduler`: schedules a list of alerts for 09:00 in Lisbon and cancels the ones that left it, one Android category per kind |
| `home.dart` | `HomeLayout`, `PreviousMonth`, `HomeRepository`: order of the cards and the month to compare with |
| `HomeSection`, `HomeLayoutPage`, `PrivateText`, `PrivacyButton`, `LastSyncText`, `ReminderNotice` | Pieces of the "Hoje" and "Início" screens |
| `store.dart` | `DomainStore`: the reference collections of a domain with few reads (below) |
| `doc.dart` | `Doc`, `DocList`: pure Dart, for the use cases of the apps |
| `DriveUploads`, `UploadTarget` | Files on their way to the owner's Google Drive: persistent queue, WorkManager task, folders and trash ([seq-drive-upload](../../docs/04-flows/seq-drive-upload.md)) |
| `uploadNotices`, `uploadState`, `UploadsPage` | What was not sent, on the first screen and on a page of its own with "Repetir" and "Descartar". The app gives its words (`UploadWords`) |
| `pdfOfPhotos` | One PDF from the photos of a paper: upright, readable, without EXIF, small enough for the Drive. The same photos always give the same file |
| `KeptFiles` | Copies of files on this phone: `always`, or `whilePossible` (Android may take the space back). `take` moves a big file without reading it. Signing out deletes them |
| `shrinkImage`, `copyVideo`, `viewFile`, `shareFile` | A photo made smaller, upright and without EXIF; a video with the same picture and sound, without where or when it was made; a file opened or shared with another app |

## Reference collections

`package:castros_core/store.dart` is only for the data layer of an app. `DomainStore('tech', marks: …)` gives `watchCached`: the screen listens to the copy on the phone, and the server is asked only for `updatedAt > mark` ("Changes only" in the [schema](../../docs/03-data/firestore-schema.md)). `sessionSyncMarks(ref, module)` keeps the marks in the preferences of the phone and removes them when the session ends.

This holds only if **every write sets `updatedAt: serverTimestamp()` and every delete goes through `deleteForGood`**, which also sets `<domain>/main.lastDeletionAt`. `fromServer`, `anyOnServer` and `onServer` throw `NeedsConnection` offline, after 10 s at the most. What `onServer` could not do in that time is not written later.

The collection is read in full when there is no mark, when part of the copy is gone, when `lastDeletionAt` changed and after 30 days. **A listener that already reads everything stays open when something is deleted**: the delete reaches it by itself. Closing it and opening the same one at once can answer with the old list as if it were up to date (seen on the Firestore emulator). The mark does not move with those deletes, so the next opening reads everything once.

The app writes its own `commit`: the Finance one needs receipts because its batches have increments; the Tech one does not.

## Notifications

The app gives `LocalAlertScheduler` one channel per kind and calls `sync` with **every** alert of the coming days whenever something changes. The id comes from the kind, the source and the repetition, so the same alert is never scheduled twice. `clearsResolved: true` also takes off the screen what was solved; only for kinds that repeat until then. Only the first 400 are scheduled: Android refuses more than 500 alarms.

The manifest of the app declares `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED` and the two receivers of `flutter_local_notifications`, turns on core library desugaring, and keeps the icons in `res/raw/keep.xml`.

## Google Drive

The app gives `bootstrapCastrosApp` an `uploadWorker`: a top-level function with `@pragma('vm:entry-point')` that calls `DriveUploads.runWorker(() => const MyTarget())`. `MyTarget` writes the reference where it belongs and says whether a file is still in use. The permission (`drive.file`) is asked for with the first file (`askOnce`) and again only from the app (`authorize`).

A file added with `isBlocked: true` has no folder yet: it waits until the app calls `release` with its folder and name. `download` gives a file that was sent.

Videos (`video/*`) have a WorkManager task of their own, so that the rest does not wait for them. They go in pieces of 4 MB and, after a failure or with the app closed, go on from the last one. By default they wait for Wi-Fi (`setVideosWifiOnly`, a choice of each phone).

With `USE_EMULATORS=true` the calls go to `http://<EMULATOR_HOST>:9250`, for a pretend Drive on the PC. Google is never contacted.

`lib/src/drive/upload_database.g.dart` is generated: `dart run build_runner build` after changing the table.

## Use from an app

```yaml
dependencies:
  castros_contracts:
    git:
      url: https://github.com/castros-labs/castros-hub.git
      path: packages/castros_contracts
      ref: <full SHA of core-v0.3.1^{commit}> # pub matches git deps only by the exact ref
  castros_core:
    git:
      url: https://github.com/castros-labs/castros-hub.git
      path: packages/castros_core
      ref: core-v0.3.1
```

For local work, a git-ignored `pubspec_overrides.yaml` in the app points to `../castros-hub/packages/castros_core` (and `castros_contracts`).

## Configuration

Build-time values come from `--dart-define-from-file=env/<flavor>.json` (git-ignored; keys in each app's `dart-defines.example.json`). No `google-services.json` is needed: `CastrosFirebase.init` builds the `FirebaseOptions` from these values.

| Key | What it is |
|---|---|
| `USE_EMULATORS` | `true`: use the Emulator Suite (project `demo-castros`) and ignore the `FIREBASE_*` keys |
| `EMULATOR_HOST` | Emulator host as seen from the device (default `10.0.2.2`, the PC from the Android emulator) |
| `FIREBASE_PROJECT_ID` | Project ID (`castros-labs-dev`, `castros-labs-prod`) |
| `FIREBASE_API_KEY` | Web API key of the project |
| `FIREBASE_APP_ID` | Android app ID (`1:…:android:…`) of the flavor |
| `FIREBASE_MESSAGING_SENDER_ID` | Project number |
| `GOOGLE_SERVER_CLIENT_ID` | Web OAuth client, for Google sign-in on Android |

The four `FIREBASE_*` values are in the Firebase console, Project settings > Your apps > the Android app. With `USE_EMULATORS=false`, `init` throws a `StateError` naming any that is empty.

## Android

The app's `MainActivity` must extend `FlutterFragmentActivity` (`local_auth`).

The Firebase emulators speak plain HTTP, which Android blocks. The app's `dev` flavor adds a `network_security_config` that allows cleartext to `10.0.2.2` and `localhost` only; `prod` stays HTTPS-only. The package cannot ship this itself, because a plugin's manifest merges into every flavor.

## Checks

```sh
flutter pub get
flutter analyze --fatal-infos
dart format --set-exit-if-changed .
```
