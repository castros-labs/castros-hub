# castros_core

Shared Flutter code for **castros-finance** and **castros-tech** ([ADR-0011](../../docs/adr/0011-shared-dart-packages.md)). castros-test never depends on it.

| Part | What it does |
|---|---|
| `bootstrapCastrosApp`, `CastrosApp` | Shared `main` and `MaterialApp.router`: Firebase, preferences, module theme, pt-PT, biometric lock and owner gate above the app's router |
| `CastrosFirebase` | Firebase init with Firestore offline persistence; Emulator Suite (`demo-castros`) with `USE_EMULATORS=true`; cache wipe |
| `OwnerSession`, `OwnerGate` | Google sign-in, owner claim gate, sign-out and revocation, as in the Hub ([seq-auth-session](../../docs/04-flows/seq-auth-session.md)). With the emulators, a test-account button signs in without OAuth |
| `BiometricGate` | Fingerprint or device PIN at start and after 2 min in the background (RF-FIN-74, RF-TECH-59) |
| `SecureWindow` | `FLAG_SECURE` on or off (RF-FIN-75, RF-TECH-60) |
| `CastrosTheme`, `themeModeProvider` | Material 3, module colour, light / dark / system saved on the device |
| `PtFormat`, `CoreStrings` | pt-PT money (`-1 234,56 €`) and date formatting, shared texts |
| `ComingSoon`, `CoreSettingsSection`, `CenteredCard` | Shared widgets |

The Drive uploader and its queue arrive with the first R1 slice that needs them.

## Use from an app

```yaml
dependencies:
  castros_core:
    git:
      url: https://github.com/castros-labs/castros-hub.git
      path: packages/castros_core
      ref: core-v0.1.0
```

For local work, a git-ignored `pubspec_overrides.yaml` in the app points to `../castros-hub/packages/castros_core` (and `castros_contracts`).

The app's `MainActivity` must extend `FlutterFragmentActivity` (`local_auth`).

The Firebase emulators speak plain HTTP, which Android blocks. The app's `dev` flavor adds a `network_security_config` that allows cleartext to `10.0.2.2` and `localhost` only; `prod` stays HTTPS-only. The package cannot ship this itself, because a plugin's manifest merges into every flavor.

## Checks

```sh
flutter pub get
flutter analyze --fatal-infos
dart format --set-exit-if-changed .
```
