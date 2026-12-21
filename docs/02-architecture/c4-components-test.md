# C4 — Level 3: Components of Castro's Test

> Internal structure of the **Castro's Test** Android app (Flutter) and of the **`/check`** web app. Both share the same concepts (catalog → session → runners → report → QR) so that they produce **identical QR payloads**. The detailed functional spec lives in [`castros-test/docs`](https://github.com/castros-labs/castros-test/tree/main/docs).

## Android app (Flutter)

```mermaid
C4Component
  title Components — Castro's Test (Android)

  Container_Boundary(app, "Castro's Test APK") {
    Component(loader, "Catalog Loader", "Dart", "Embedded baseline catalog asset + cached latest; optional fetch of catalog-latest.json")
    Component(update, "Update Checker", "Dart", "Reads version.json when online; offers APK download")
    Component(pair, "Pairing Scanner", "mobile_scanner", "Mandatory scan (or typed code) of the Tech test-session QR (opaque token)")
    Component(profile, "Profile Selector", "Flutter UI", "Phone / Tablet profile; Quick / Complete / Free mode")
    Component(engine, "Session Engine", "Dart state machine", "Guided sequence, auto-advance, free list, re-runs, result states")
    Component(perm, "Permission Broker", "permission_handler", "Just-in-time permission requests per test")
    Component(runners, "Test Runners", "Flutter plugins + method channels", "One runner per test code: display, touch, audio, camera, sensors, NFC, BT/Wi-Fi, battery, biometrics, buttons, charging")
    Component(store, "Result Store", "In-memory + temp dir", "Results, measured values, short notes; temp recordings")
    Component(report, "Report Builder", "Dart", "Builds the compact CT1 JSON (indexes from the catalog version)")
    Component(codec, "QR Codec", "castros_contracts CT1 codec (dart:io deflate, Base45, CRC32)", "Encode, split into parts if > 1200 chars")
    Component(render, "QR Renderer + Summary", "qr_flutter", "Final screen: totals, failures, QR (multi-part carousel)")
    Component(cleanup, "Cleanup & Uninstall", "Android intents", "Deletes temp files; ACTION_DELETE for uninstall")
  }

  Container_Ext(check, "castros-check Hosting", "catalog-latest.json, version.json, APK")
  Container_Ext(tech, "Castro's Tech", "Reads the QR")

  Rel(loader, check, "GET (optional)", "HTTPS")
  Rel(update, check, "GET version.json", "HTTPS")
  Rel(profile, loader, "Gets profiles/tests")
  Rel(pair, engine, "Pairing token")
  Rel(profile, engine, "Starts session")
  Rel(engine, perm, "Requests permission")
  Rel(engine, runners, "Runs test")
  Rel(runners, store, "Writes result")
  Rel(engine, report, "On finish")
  Rel(report, store, "Reads")
  Rel(report, codec, "Encodes")
  Rel(codec, render, "QR strings")
  Rel(render, tech, "Displayed QR", "camera")
  Rel(render, cleanup, "Done")

  UpdateLayoutConfig($c4ShapeInRow="4", $c4BoundaryInRow="1")
```

## `/check` web (lives in `castros-hub/src/check`)

| Component | Technology | Equivalent in the APK |
|---|---|---|
| Catalog Loader | `fetch` + service worker cache | Catalog Loader (no embedded asset: needs one online load) |
| Profile Detector + Selector | UA hints + 1-tap manual selector (Phone / Tablet / Laptop) | Profile Selector |
| Session Engine | TypeScript port of the same state machine (shared test vectors) | Session Engine |
| Web Runners | Canvas (colours, dead pixels), Pointer Events (touch, multitouch), Web Audio (L/R speakers), `getUserMedia` (mic, cameras), `DeviceMotionEvent` (with iOS permission), Keyboard Events (PT layout), Battery API (Chromium only), manual checklist (ports) | Test Runners |
| Report Builder + QR Codec | `fflate` + Base45 + CRC32 (same contract) | Report Builder + QR Codec |
| QR Renderer + Summary | `qrcode` (SVG) | QR Renderer |

## Design rules

1. **Indexes come from the catalog version.** The report stores `r: [[index, status, value?]]`, where `index` is the position in `tests[]` of catalog `cv`. Tech resolves it with the immutable `catalog-v{cv}.json`.
2. **Every runner declares its availability**: `available`, `unavailable → Não aplicável` (for example no NFC or no jack), or `needsPermission`. The engine never fails a test because of a missing feature.
3. **No personal data leaves the device.** No IMEI, serial number, accounts, photos or recordings. Recordings stay in the temp dir and are deleted at the end.
4. **Canonical output.** Given the same results, the Dart and TypeScript report builders produce the same **canonical JSON** (fixed key order, no whitespace). The deflate bytes may differ between libraries, so every decoder must accept the output of every encoder (cross-decoding verified by `contracts/test-vectors/qr-codec.json`).
