# Flow — Notifications (local on Android, generic Web Push on the PWA)

> Two channels with different privacy levels. **Android** notifications are scheduled locally and may be descriptive, because their text never leaves the device. **Web Push** (PWA, including iPhone) is sent by the bot, which only knows counts, so the text is **generic**.

## Sequence

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant FA as castros-finance (Android)
  participant LN as Android notification scheduler
  participant FS as Firestore
  participant HUB as Hub PWA (iPhone)
  participant GH as GitHub Actions (daily-push)
  participant PS as Web Push service (Apple/Google)

  O->>FA: Save vehicle deadline "IUC Viatura A" due 2026-12-31
  FA->>LN: schedule local notifications at −30, −15, −7 days ("IUC Viatura A vence em 15 dias")
  FA->>FS: set notifications/main/schedule/fin-vdl-{id} {module: finance, kind: vehicleIuc, dueAt, offsetsDays: [30,15,7], active: true}
  Note right of FS: No names, no amounts, no free text

  O->>HUB: Settings → "Ativar notificações neste dispositivo" (user gesture, PWA installed)
  HUB->>HUB: Notification.requestPermission() + pushManager.subscribe(VAPID public key)
  HUB->>FS: add pushSubscriptions/{id} {endpoint, keys, deviceLabel}

  Note over GH: cron "0 8 * * *" (UTC) + workflow_dispatch
  GH->>FS: sign in as bot · query schedule where active == true and dueAt ≤ today + 30 d
  GH->>GH: due = items where (dueAt − offset) == today (Lisbon) and lastNotified.offset != offset
  alt due count > 0
    GH->>FS: read pushSubscriptions (invalidAt == null)
    loop each subscription
      GH->>PS: send {title: "castro's hub", body: "Tens 2 alertas pendentes (Finanças)"} signed with VAPID
      alt 404 / 410 Gone
        GH->>FS: update pushSubscriptions/{id} {invalidAt: serverTimestamp()}
      end
    end
    GH->>FS: update each due item {lastNotified: {offset, at}}
  end
  PS-->>HUB: Service worker shows notification. Tap opens /alerts
  HUB-->>O: Full descriptive list (read with owner identity)
```

## Alert sources

| Module | `kind` | Offsets (days) | Android local | Web Push |
|---|---|---|---|---|
| finance | `vehicleIuc`, `vehicleInsurance`, `vehicleInspection`, `vehicleMaintenance` | 30, 15, 7 | ✔ descriptive | ✔ generic |
| finance | `warrantyExpiry` | 30 | ✔ | ✔ |
| finance | `cardStatement` (day 16) | 0 | ✔ | ✔ |
| finance | `pprInterest` (day 28) | 0 | ✔ | ✔ |
| finance | `savingsCertificateCapitalization` (per lot, quarterly) | 0 | ✔ | ✔ |
| finance | `recurringPending` | 0 | ✔ | ✔ |
| tech | `woStalled` (14 d), `woReadyNotPicked` (7 d), `woDeliveredUnpaid` | 0 | ✔ | ✔ |

The Android scheduler is rebuilt from Firestore on app start and after each relevant write. That keeps the alerts right after a reinstall or when data was edited in the Hub.
