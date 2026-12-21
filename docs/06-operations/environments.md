# Environments

| | Local | Development | Production |
|---|---|---|---|
| Firebase project | Emulator Suite (`demo-castros`) | `castros-labs-dev` (Spark) | `castros-labs-prod` (Spark) |
| Data | Seeded fixtures (fictitious) | Fictitious, plus restore drills | **Real** (owner only) |
| Hub URL | `localhost:5173` | `castros-hub-dev.web.app` + PR preview channels | `castros-hub.web.app` |
| Check URL | `localhost:5174/check/` | `castros-check-dev.web.app` | `castros-check.web.app` |
| Android apps | `flutter run` against emulators | Flavor `dev` (`*.dev` application ID, different icon) | Flavor `prod` |
| Who deploys | — | CI on every merge to `main` | CI after dev succeeds + approval by the owner (GitHub environment `production`) |
| Bot user | Emulator user | `bot@…` (dev) | `bot@…` (prod), different password |

## Rules

1. **Development never touches real data.** Tests, the E2E smoke tests and restore drills run on emulators or on `castros-labs-dev`.
2. Each project has its own OAuth client, API key restrictions and bot user.
3. The Android flavors `dev` and `prod` can be installed side by side (different application IDs: `pt.castroslabs.finance.dev` / `pt.castroslabs.finance`).
4. `.firebaserc` aliases: `dev` and `prod` ([`firebase/.firebaserc`](../../firebase/.firebaserc)). Hosting targets: `hub` and `check`.
5. Emulator ports: Auth 9099, Firestore 8080, Hosting 5000, UI 4000 ([`firebase/firebase.json`](../../firebase/firebase.json)).

## Prerequisites (R0 checklist)

- [ ] Google account with 2-Step Verification on
- [ ] Create `castros-labs-dev` and `castros-labs-prod` on Spark, **without** linking a billing account
- [ ] Firestore in Native mode, location `eur3` (or `europe-west1`); the location is permanent
- [ ] Hosting sites `castros-hub`, `castros-check` (+ `-dev`); confirm the IDs are free
- [ ] Auth providers: Google (owner) + Email/Password (bot only); disable self-service sign-up in the UI
- [ ] OAuth consent screen: External, **In production**, scope `drive.file`, app name "Castro's Hub"
- [ ] API key restrictions (HTTP referrers, Android package + SHA-1)
- [x] GitHub org `castros-labs`, public repos, rulesets on `main` (PR required, status checks, linear history), Dependabot, CodeQL, secret scanning with push protection
- [x] GitHub environment `production` with the owner as required reviewer (all repos), `dev` in castros-hub
