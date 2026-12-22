# castros_contracts

Pure Dart package shared by castros-finance, castros-tech and castros-test ([ADR-0011](../../docs/adr/0011-shared-dart-packages.md)).

| Part | Where | What |
|---|---|---|
| Generated models | `lib/src/generated/` | One immutable class per object of `contracts/*.schema.json`: validating `fromJson`, `toJson` in schema order (canonical JSON), `copyWith`, `==`. **Never edit**: change the schema and run `npm run contracts:gen` in castros-hub ([ADR-0013](../../docs/adr/0013-contract-code-generation.md)) |
| Seed documents | `lib/src/generated/*_seed.g.dart` | `contracts/seed/*.json` as Dart constants, e.g. `financeCategoriesSeed` (the 23 categories) |
| `Money`, `Micros` | `lib/src/money/` | Integer cents and millionths; every rounding is half-even |
| `LisbonDate`, `YearMonth` | `lib/src/time/` | Calendar date and month, strict parsing |
| `Ct1`, `Ct1Collector` | `lib/src/ct1/` | CT1 QR codec: canonical JSON, raw deflate, CRC-32, Base45, parts, 4096-byte inflate cap |
| `PairingToken` | `lib/src/pairing/` | CTP1 pairing QR and typed code |

## Using it in an app

```yaml
dependencies:
  castros_contracts:
    git:
      url: https://github.com/castros-labs/castros-hub.git
      path: packages/castros_contracts
      ref: contracts-v0.2.0
```

For local work, add a git-ignored `pubspec_overrides.yaml` in the app:

```yaml
dependency_overrides:
  castros_contracts:
    path: ../castros-hub/packages/castros_contracts
```

## Model conventions

- Short JSON keys get readable names from `x-name` (`cv` → `catalogVersion`). JSON keeps the short keys.
- `cents` → `Money`, `micros` → `Micros`, `date` → `LisbonDate`, `month` → `YearMonth`, `instant` → `DateTime` (UTC).
- An optional property is `null` when absent. An optional property that can also be JSON `null` is `Nullable<T>?`: `null` when absent, `Nullable(null)` when present as `null`.
- `fromJson` throws `ContractViolation(path, message)` and checks the whole schema, `if/then` rules included. Build a model by hand and round-trip it through `fromJson(toJson())` to validate it (`Ct1.encode` does).
- `LisbonDate` rejects impossible dates such as `2026-02-30`, which the schema pattern alone accepts.
- Converting Firestore `Timestamp` to and from `instant` belongs to each app's repository layer.

Uses `dart:io` for deflate, so it runs on the VM, Android and iOS, not on the web (the Hub has its own generated TypeScript).

## Commands

```bash
dart pub get
dart analyze --fatal-infos
dart format --set-exit-if-changed .
```
