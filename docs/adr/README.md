# Architecture Decision Records

Format: [MADR](https://adr.github.io/madr/) (lightweight). An ADR is never edited after acceptance. A new ADR supersedes it instead.

| ADR | Title | Status | Date |
|---|---|---|---|
| [0001](0001-zero-cost-platform.md) | Zero-cost platform: Firebase Spark + GitHub Actions | Accepted | 2026-11-25 |
| [0002](0002-stack-flutter-react-json-schema.md) | Flutter for mobile, React/Vite/TS for the Hub, JSON Schema contracts | Accepted | 2026-11-25 |
| [0003](0003-single-project-logical-isolation.md) | Single Firebase project with logical Finance/Tech isolation and a bridge | Accepted | 2026-11-25 |
| [0004](0004-google-drive-file-storage.md) | Google Drive (`drive.file`) as the only file store | Accepted | 2026-11-25 |
| [0005](0005-offline-qr-diagnostics-transport.md) | Offline QR (CT1) as the only channel out of the device under test | Accepted | 2026-11-25 |
| [0006](0006-least-privilege-automation.md) | Least-privilege automation: bot user + Hosting-only SA, no Admin SDK in CI | Accepted | 2026-11-25 |
| [0007](0007-ios-via-pwa.md) | iOS through the Hub PWA (no paid Apple program) | Accepted | 2026-11-25 |
| [0008](0008-client-side-backups.md) | Client-side encrypted backups to Drive | Accepted | 2026-11-25 |
| [0009](0009-device-passcode-encryption.md) | Client device unlock codes: client-side envelope encryption | Superseded by 0010 | 2026-12-01 |
| [0010](0010-device-unlock-code-hobby-scope.md) | Client device unlock codes kept on the device record (hobby scope) | Accepted | 2026-12-01 |
| [0011](0011-shared-dart-packages.md) | Shared Dart packages (`castros_contracts`, `castros_core`) for the Flutter apps | Accepted | 2026-12-21 |
| [0012](0012-on-device-receipt-reading.md) | Receipts read on the phone, AT fiscal QR first | Accepted | 2026-12-21 |
| [0013](0013-contract-code-generation.md) | Contract code generation with an in-repo generator (Zod + plain Dart) | Accepted | 2026-12-21 |
| [0014](0014-keyless-hosting-deploys.md) | Keyless Hosting deploys with Workload Identity Federation | Accepted | 2026-12-22 |
| [0015](0015-public-site-separate-project.md) | Public site in its own repository and Firebase project | Accepted. Point 6 amended by 0016 | 2026-12-22 |
| [0016](0016-contact-messages-before-final-test.md) | Contact messages open before the final test | Accepted | 2026-12-22 |

## Template

```markdown
# ADR-NNNN — Title
- Status: Proposed | Accepted | Superseded by ADR-XXXX
- Date: YYYY-MM-DD
## Context
## Decision
## Consequences (positive / negative)
## Alternatives considered
```
