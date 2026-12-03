# Flow — Offline diagnostics → QR → attach to WO

> The device under test **never** authenticates, never receives private data and never writes to Firestore. The QR is the only channel out, and it is read by the owner. Contract: [`qr-payload.schema.json`](../../contracts/qr-payload.schema.json) · Envelope: [contracts/README](../../contracts/README.md#the-ct1-qr-envelope) · Decision: [ADR-0005](../adr/0005-offline-qr-diagnostics-transport.md).

## Sequence

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant TA as Castro's Tech (owner phone)
  participant FS as Firestore
  participant CT as Castro's Test (client device)
  participant H as castros-check Hosting

  Note over O,CT: Mandatory pairing: every session belongs to a WO test session
  O->>TA: Open WO-0042 → "Nova sessão de teste" (or show the open one)
  TA->>TA: token = random 12 chars [A-Za-z0-9_-]
  TA->>FS: set tech/main/testSessions/{token} {woId, seq, phase, status: open}
  TA-->>O: Pairing QR "CTP1:{token}" + typed code (no WO number, no names)
  O->>CT: Scan pairing QR or type the code
  CT->>CT: Keep token in memory only · Começar enabled

  opt Device has Internet (optional)
    CT->>H: GET /catalog/catalog-latest.json, /version.json
    H-->>CT: catalog v{n} (if newer than cache) + latest APK version
  end
  Note over CT: Without network: embedded baseline catalog or last cached

  O->>CT: Choose profile (Telemóvel / Tablet) and mode (Rápido / Completo / Livre)
  loop Each test of the session
    CT->>CT: Request permission just-in-time (if needed)
    CT->>CT: Run runner → Passou / Falhou / Ignorado / Não aplicável (+ value, note ≤ 40)
  end
  opt Owner cancels the session
    O->>CT: Cancelar sessão + reason (rc 1–5, text ≤ 60)
    CT->>CT: Results so far, rest Ignorado, x = {rc, rt}
  end
  CT->>CT: Build canonical JSON (cv, results by index, battery, pt, x?)
  CT->>CT: rawDeflate → CRC32 → Base45 → split ≤ 1200 chars
  CT-->>O: Summary screen + QR (1–4 parts) — offline
  CT->>CT: Delete temp recordings, offer "Desinstalar"

  O->>TA: "Importar diagnóstico" → scan QR (all parts)
  TA->>TA: Decode + validate (see activity below)
  TA->>FS: get testCatalog/published/versions/{cv} (cache first)
  FS-->>TA: Catalog snapshot (resolve index → code, name)
  TA->>FS: get testSessions/{pt}
  FS-->>TA: {woId, seq, phase, status}
  alt Session open
    TA->>TA: WO + session #n + phase
  else Session already closed
    TA->>TA: Warn, offer a new session of the same WO
  else Unknown token (not synced yet)
    O->>TA: Pick WO → session created (linkedManually)
  end
  alt Completed report
    TA-->>O: Preview: totals, failures, phase
    O->>TA: Confirm
    TA->>FS: batch: diagnostics/{id} (outcome completed), activeDiagnostics.{phase}, testSessions/{pt} imported
  else Cancellation report (x)
    TA-->>O: Preview: "Sessão cancelada no teste" + reason
    O->>TA: Confirm
    TA->>FS: batch: diagnostics/{id} (outcome cancelled), testSessions/{pt} cancelledInTest
  end
  TA-->>O: Session logged in the WO. Comparison pré vs pós uses completed diagnostics
```

The Hub follows the same import path from the Tech module, using the webcam or an uploaded screenshot (`importedVia: hub`).

## Activity — decode and validate (Tech and Hub)

```mermaid
flowchart TD
  A([QR string read]) --> B{"Header matches<br/>^CT1:[1-4]/[1-4]:SID:CRC:…$ ?"}
  B -- no --> X1[/"Rejeitar: não é um relatório Castro's Test"/]
  B -- yes --> C{"All parts of SID<br/>collected?"}
  C -- no --> C1[Show 'k/n lidos'<br/>keep scanning] --> A
  C -- yes --> D[Concatenate chunks in part order<br/>Base45 decode]
  D --> E{CRC32 OK?}
  E -- no --> X2[/"Rejeitar: leitura corrompida, repetir"/]
  E -- yes --> F["Inflate with 4096-byte cap"]
  F --> G{"≤ 4096 bytes and<br/>valid UTF-8 JSON?"}
  G -- no --> X3[/"Rejeitar: payload inválido"/]
  G -- yes --> H{"Valid against<br/>qr-payload.schema.json?"}
  H -- no --> X3
  H -- yes --> I{"catalog-v{cv}<br/>available?"}
  I -- no --> I1[Fetch from Firestore<br/>or ask to go online] --> I
  I -- yes --> J{"All indexes &lt; tests.length<br/>and unique?"}
  J -- no --> X3
  J -- yes --> K[Sanitise notes:<br/>strip control chars, plain text only]
  K --> L([Preview and attach])
```

## Failure handling

| Situation | Behaviour |
|---|---|
| A part is missing (multi-QR) | Tech keeps the parts it has for 10 minutes, keyed by session ID, and shows which parts are missing |
| `cv` greater than any known version | Tech refreshes the catalog. If it is still unknown, it rejects the import ("catálogo desconhecido") |
| Token of a session already closed | Warning; the owner can attach the report as a new session of the same WO |
| No report will ever come (client left, app crashed and cannot pair again) | The owner cancels the open session in the Tech with a reason ("Relatório não lido" or another); open ≥ 24 h raises `testSessionOpen` |
| A diagnostic already exists for that phase | A **new version** is added (`supersedesId`) and becomes active. Nothing is overwritten |
| Same QR imported twice | Detected by `sha256(rawQr)` among the WO's diagnostics, with a "já importado" warning |
