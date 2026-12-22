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

## Public site

Its own pair of projects ([ADR-0015](../adr/0015-public-site-separate-project.md)), both Spark, without billing and without Google Analytics:

| | Development | Production |
|---|---|---|
| Firebase project | `castros-labs-public-dev` (created at the start of S1) | `castros-labs-public` (created for S0; Firestore and Auth only from S1) |
| Emulators | `demo-castros-public`, Auth 9199, Firestore 8180 ([`firebase/public/firebase.json`](../../firebase/public/firebase.json)), side by side with the private ones | — |
| Hosting site | `castrosfix-dev` | `castrosfix`, domain `castrosfix.pt`; `www` redirects to it |
| Used by | Hub dev, Tech DEV | Hub prod, Tech prod |
| Deploy | `castros-site` CI, on merge | `castros-site` CI, on merge and on "Publicar site" |

Configuration added to the clients. Firebase web config values are public identifiers, not secrets:

| Client | Release | Names | Where |
|---|---|---|---|
| Hub | S1 | `VITE_PUBLIC_FIREBASE_PROJECT_ID`, `VITE_PUBLIC_FIREBASE_API_KEY`, `VITE_PUBLIC_FIREBASE_APP_ID`, `VITE_PUBLIC_SITE_URL` | `.env`; variables of the GitHub environments `dev` and `production` |
| Castro's Tech | S2 | `PUBLIC_FIREBASE_PROJECT_ID`, `PUBLIC_FIREBASE_API_KEY`, `PUBLIC_FIREBASE_APP_ID`, `PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `PUBLIC_SITE_URL` | `env/dev.json`, `env/prod.json` |

castros-finance and Castro's Test never connect to the public project.

## Rules

1. **Development never touches real data.** Tests, the E2E smoke tests and restore drills run on emulators or on `castros-labs-dev`.
2. Each project has its own OAuth client, API key restrictions and bot user.
3. The Android flavors `dev` and `prod` can be installed side by side (different application IDs: `pt.castroslabs.finance.dev` / `pt.castroslabs.finance`).
4. `.firebaserc` aliases: `dev` and `prod` ([`firebase/.firebaserc`](../../firebase/.firebaserc)). Hosting targets: `hub` and `check`.
5. **Exception to "no real data before the final test":** the public site shows the owner's real contacts, area and prices from S0 on, because the printed business cards already point to it. They live in the configuration of `castros-site` and in `site/**`, never in documentation or examples. Client data (requests, reviews, tracking) stays closed until the final test.
6. Emulator ports of the private project: Auth 9099, Firestore 8080, Hosting 5000, UI 4000 ([`firebase/firebase.json`](../../firebase/firebase.json)).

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

## Prerequisites of the public site

S0:

- [x] Create `castros-labs-public` on Spark, **without** a billing account and without Google Analytics (project number `435537484455`)
- [x] Hosting site `castrosfix`
- [ ] Domain `castrosfix.pt` (+ `www` redirect)
- [ ] Keyless deploy for `castros-site` ([RB-11](runbooks.md#rb-11--set-up-keyless-hosting-deploys-once-per-project))

S1, in each public project ([RB-12](runbooks.md#rb-12--set-up-a-public-project)):

- [ ] Create `castros-labs-public-dev` and its site `castrosfix-dev`
- [ ] Firestore in Native mode, location `eur3`; rules and indexes deployed
- [ ] Google sign-in accepting the client ID of the private project, owner claim, self-service sign-up off, API keys restricted
