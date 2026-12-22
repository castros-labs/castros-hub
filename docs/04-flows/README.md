# 04 — Cross-cutting flows

Sequence, activity and state diagrams for flows that span **more than one app or service**. Flows that stay inside one domain are documented in the corresponding repo.

| Flow | Diagrams | Requirements |
|---|---|---|
| [Offline diagnostics → QR → WO](seq-diagnostic-qr.md) | Sequence (pairing + session + import), activity (decode/validate) | RF-HUB-23…25, `castros-test`, `castros-tech` |
| [Bridge Tech → Finance](seq-bridge.md) | Sequence (payment, confirm, reversal), state (event) | RF-HUB-19…22 |
| [WO numbering (provisional → final)](seq-wo-numbering.md) | Sequence, state (number) | RF-HUB-18, `castros-tech` |
| [Google Drive upload + local queue](seq-drive-upload.md) | Sequence (Android and PWA), state (queue item) | RF-HUB-11…18 |
| [Quote update job](seq-quotes.md) | Sequence | RF-HUB-26…28 |
| [Catalog publication](seq-catalog-publish.md) | Sequence | RF-HUB-23…25 |
| [Notifications (local + generic Web Push)](seq-notifications.md) | Sequence | RF-HUB-29…32 |
| [Authentication, idle lock and revocation](seq-auth-session.md) | Sequence, state (session) | RF-HUB-01…05 |
| [Backup and restore](seq-backup-restore.md) | Sequence, activity (retention) | RF-HUB-33…37 |
| [Public site publication](seq-site-publish.md) | Sequence | RF-HUB-44…48, 50, `castros-site` |
| [Quote request → WO, tracking, review](seq-lead-to-wo.md) | Sequence | RF-HUB-49, 51, 53, `castros-site`, `castros-tech` |

## Domain flows (documented in the app repos)

| Flow | Repo |
|---|---|
| Auto-categorisation algorithm (sequence + activity) | [`castros-finance/docs`](https://github.com/castros-labs/castros-finance/tree/main/docs) |
| Credit-card statement cycle (state + activity, day-16 rule) | `castros-finance/docs` |
| Round Up, Calculadora de Alocação, Desafio | `castros-finance/docs` |
| WO lifecycle (7 + 2 states) | [`castros-tech/docs`](https://github.com/castros-labs/castros-tech/tree/main/docs) |
| Stock consumption, PDF generation | `castros-tech/docs` |
| Test session state machine (guided / free, modes) | [`castros-test/docs`](https://github.com/castros-labs/castros-test/tree/main/docs) |
