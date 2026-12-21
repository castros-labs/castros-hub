# ADR-0011 — Shared Dart packages for the Flutter apps

- Status: Accepted
- Date: 2026-12-21

## Context

castros-finance, castros-tech and castros-test live in separate repositories, but they need the same code:

- the models generated from [`contracts/`](../../contracts/README.md), the money and date types and the CT1 codec (all three apps);
- the Firebase bootstrap, Google sign-in with the owner claim gate, the biometric lock, `FLAG_SECURE`, the Drive uploader with its queue and the theme (finance and tech).

[ADR-0002](0002-stack-flutter-react-json-schema.md) and the [roadmap](../07-roadmap.md) only spoke of "a Flutter template shared by finance and tech", without saying whether the shared code is copied or imported. Copies drift: a fix made in one app is forgotten in the others, and contract models that differ between producer and consumer break the bridge or the QR import without any error at build time.

## Decision

Two Dart packages live in `castros-hub`, next to the contracts they are generated from.

| Package | Path | Kind | Contents | Used by |
|---|---|---|---|---|
| `castros_contracts` | `packages/castros_contracts` | Pure Dart (no Flutter) | Models generated from `contracts/*.schema.json`; `Money` (integer cents, half-even), `Micros`, `LisbonDate`, `YearMonth`; CT1 codec (canonical JSON, raw deflate, CRC-32, Base45, split and join); `CTP1` pairing parser | finance, tech, test |
| `castros_core` | `packages/castros_core` | Flutter | Firebase init (emulators, offline persistence), Google sign-in + owner claim gate, `BiometricGate`, `SecureWindow`, Drive uploader + upload queue, theme (light, dark, system), pt-PT l10n base, shared widgets | finance, tech |

- Apps depend on the packages through **git dependencies pinned to a tag**:

  ```yaml
  dependencies:
    castros_contracts:
      git:
        url: https://github.com/castros-labs/castros-hub.git
        path: packages/castros_contracts
        ref: contracts-v0.1.0
  ```

- Local development uses a git-ignored `pubspec_overrides.yaml` in each app (`path: ../castros-hub/packages/<name>`), so a package change can be tried in an app before it is tagged.
- Tags are `contracts-vX.Y.Z` and `core-vX.Y.Z` (semver). A breaking schema change is a major bump.
- The generated Dart code is committed in `castros_contracts`. The CI regeneration diff ([RNF-25](../01-requirements/non-functional-requirements.md)) runs in `castros-hub`.
- **castros-test never depends on `castros_core`**: no Firebase and no telemetry in the diagnostics app. `tool/check_forbidden_deps.dart` enforces it.
- The Hub keeps its own generated TypeScript in `castros-hub` and does not use these packages.

## Consequences

Positive:

- One fix reaches every app.
- Producer and consumer always use identical models.
- A schema change and its regenerated Dart land in the same PR.
- The test app stays free of Firebase.

Negative:

- A package change needs a tag and a `ref` bump in each app that wants it.
- `castros-hub` holds Dart code next to the React app (two toolchains in one repo).
- Git dependencies resolve more slowly than path dependencies.

## Alternatives considered

- **Copy a template into each app.** Simplest start, but every fix is repeated and the copies drift. Rejected.
- **A separate `castros-core` repository.** Cleaner separation, but the contracts and their generated models would live in different repos, so each schema change would need two PRs. Rejected.
- **Publish to pub.dev.** Public versioning for code used only here, with no benefit. Rejected.
- **Git submodules.** Awkward on Windows and in CI. Rejected.
