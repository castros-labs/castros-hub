# Flow — WO numbering (provisional → final)

> Sequential numbers (`WO-0001`, `WO-0002`…) must never repeat, even when a WO is created offline on the phone and another one in the Hub. Final numbers are therefore assigned **only by a Firestore transaction**, which needs the network.

**In the app every WO starts with a provisional number, also with a connection.** There is one path instead of two: the app watches the provisional WOs that the server already has and numbers them one by one, oldest first. Online this takes a second or two.

**In the Hub a WO is born with its final number.** The Hub only writes with a connection, so the client, the device, its unlock code, the WO and the counter are one transaction: all of it or nothing. The WO still gets a `provisionalNumber`, which is never shown.

## Sequence

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant TA as Castro's Tech
  participant Q as Local queue (Drift)
  participant FS as Firestore
  participant D as Google Drive

  O->>TA: New WO (no network at the bench)
  TA->>FS: set workOrders/{id} {woNumber: null, provisionalNumber: "WO-TMP-7QK2", numberStatus: provisional} (pending write, local cache)
  O->>TA: Take 3 intake photos + intake receipt PDF
  TA->>Q: enqueue photos (blocked: waiting for final number)
  TA->>TA: Render intake PDF with "WO-TMP-7QK2" → share via WhatsApp
  TA->>TA: documents/{d} {numberAtGeneration: WO-TMP-7QK2, regenerateOnFinalNumber: true}

  Note over TA,FS: Network comes back
  TA->>FS: Pending writes sync (WO exists on the server)
  TA->>FS: runTransaction:<br/>read counters/workOrders {next: 42}<br/>update counter next = 43<br/>update WO {woNumber: "WO-0042", numberStatus: final}
  alt Transaction contention (Hub assigned a number at the same time)
    FS-->>TA: Aborted, or permission-denied → tried again with the fresh counter
  end
  FS-->>TA: Committed
  TA->>D: Create folder castro's labs/Tech/WO/WO-0042/
  TA->>FS: WO.driveFolderId = …
  TA->>Q: Unblock queued photos → upload into the new folder
  TA->>TA: Regenerate intake PDF with "WO-0042" (version 2) → upload
```

## Sequence — intake on the Hub

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant H as castro's hub
  participant FS as Firestore

  O->>H: Nova reparação (nothing is written while typing)
  O->>H: "Criar reparação"
  H->>FS: runTransaction:<br/>read the WO (ids chosen when the form opened), counters/workOrders {next: 43}, client and device<br/>write the client and the device (only what is new), the WO {woNumber: "WO-0043", numberStatus: final}, counter next = 44
  alt Another device took the number
    FS-->>H: Aborted, or permission-denied → tried again with the fresh counter
  else The answer was lost
    O->>H: "Criar reparação" again
    H->>FS: The WO is already there → its number, nothing is written
  end
  FS-->>H: Committed → page of WO-0043
```

## State — WO number

```mermaid
stateDiagram-v2
  [*] --> provisional: create in the app (online or offline)
  [*] --> final: create in the Hub (one transaction)
  provisional --> final: transaction (counter.next = n + 1)
  final --> [*]
  note right of provisional
    Drive folder not created
    uploads blocked
    PDFs show WO-TMP-xxxx
  end note
```

## Guarantees

| Guarantee | Mechanism |
|---|---|
| No duplicate numbers | Firestore transaction + rule: `counter.next == number` before the commit (`get`, skipped when the counter does not exist yet) and `counter.next == number + 1` after it (`getAfter`). Known limit: the rules do not detect two WOs with the same number inside one single commit, so a transaction must assign one number to one WO |
| Several devices at once | The rules read the counter too, and may refuse a transaction (`permission-denied`) before Firestore reports the contention. The SDK does not retry a refusal, so **the client must**: a few times, with a short random wait, reading everything again |
| Lost answer | The next attempt finds the WO already numbered, or already created, and does nothing |
| No gaps caused by retries | The counter only moves inside the same transaction that writes the number |
| Number never changes once final | Rule: `woNumber` can only change when the previous value is `null` |
| Provisional numbers do not collide visibly | 4 random characters from `[0-9A-Z]` (1.68 M combinations), shown only until sync |
| Configurable start (e.g. continue the old series) | `counters/workOrders.next` is created in Definições with any value ≥ 1, only while no WO has a number |
