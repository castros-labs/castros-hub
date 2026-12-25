# CLAUDE.md — castros-hub

Talk to the owner in **European Portuguese (PT-PT)**. Code, comments, commit messages, READMEs and ADRs are in English. UI strings are in PT-PT.

## What this repo is

- **castro's hub**: React + Vite + TypeScript PWA (TanStack), plus the public `/check` site (Castro's Test on the web).
- The **global documentation** (`docs/`), the **JSON Schema contracts** (`contracts/`), the **Firebase config and rules** (`firebase/`) and, from R0, the **shared Dart packages** `packages/castros_contracts` and `packages/castros_core` ([ADR-0011](docs/adr/0011-shared-dart-packages.md)).
- **The documentation is the specification.** If code and docs disagree, ask the owner; when the decision changes, the docs change in the same PR.

## Where to look (read only what the current slice needs)

| Topic | File |
|---|---|
| Release order, scope and development approach | `docs/07-roadmap.md` |
| Hub requirements (RF-HUB-xx), cross-cutting and NFRs | `docs/01-requirements/` |
| Firestore schema, rules, domain model | `docs/03-data/` |
| Critical flows (sequence diagrams) | `docs/04-flows/` |
| Security and accepted risks | `docs/05-security.md` |
| Decisions | `docs/adr/` (never edit an accepted ADR; supersede it) |
| Contracts, CT1 QR format, test vectors | `contracts/README.md`, `contracts/test-vectors/` |
| "Hoje" dashboards | `docs/08-daily-dashboards.md` |
| Finance, Tech and Test business rules | sibling repos, `docs/04-domain/` |

## How we work

1. Releases in order **R0 → R6**, one slice (a few RFs) per session.
2. Start every slice in **plan mode**: read the RFs, Gherkin and domain docs of the slice, propose the plan, and wait for the owner's OK before writing code.
3. Implement until it **builds and opens**. `npm run lint`, `tsc --noEmit` and `dart analyze` must be clean.
4. **No automated tests during the slices.** Everything is tested in the **Grande teste final** after R6 (vectors, Gherkin, rules in the Emulator Suite, end-to-end). Do not add test files unless the owner asks.
5. One PR per slice, small commits, Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`). List the RF ids in the PR description.
6. **Never `git push`, `firebase deploy` or create releases without asking.**

## Rules that are never broken

- **Money is integer cents**, rounding **half-even**. Never floats for money.
- **Contracts first**: change the schema, then regenerate. Never edit generated code by hand.
- **0 €/month**: Firebase Spark only. No Cloud Functions, no Cloud Storage, no paid APIs or plans.
- **No Admin SDK key** anywhere. CI uses the rules-restricted bot user and a Hosting-only service account ([ADR-0006](docs/adr/0006-least-privilege-automation.md)). Actions pinned by SHA; no `pull_request_target`.
- **Secrets** only in the git-ignored `.env` (names in `.env.example`) or in GitHub Secrets. Never read, print or commit them.
- **No real data** in any environment until the final test passes. One exception: messages from the contact page of the site ([ADR-0016](docs/adr/0016-contact-messages-before-final-test.md)). Examples, fixtures and seeds are **anonymised**: no real people, shops or brands ("Loja A", "Correio registado").
- **Finance and Tech never share collections.** The only link is `bridge/` with idempotent IDs ([ADR-0003](docs/adr/0003-single-project-logical-isolation.md)).
- Client-facing documents (PDFs, exports, `/check`) never show **costs, margins or device unlock codes**. The unlock code is hidden until "Mostrar" and cannot be copied ([ADR-0010](docs/adr/0010-device-unlock-code-hobby-scope.md)).
- **Design**: minimalist, simple and intuitive, following [`brand/README.md`](brand/README.md) (logo, black `#050505` and white, Inter, WCAG AA).

## Commands

| What | Command |
|---|---|
| Validate contracts, examples and vectors | `pip install -r contracts/tools/requirements.txt` (in a venv) · `python -I contracts/tools/validate.py` |
| Generate TS + Zod and Dart models from the schemas ([ADR-0013](docs/adr/0013-contract-code-generation.md)) | `npm run contracts:gen` · check only: `npm run contracts:check` (needs `dart` on the PATH, or `DART=<path>`) |
| Typecheck | `npm run typecheck` |
| Web app | `npm install` · `npm run dev` (http://localhost:5173, uses the emulators when there is no `.env`) · `npm run build` · `npm run lint` · `npm run bundle:check` (after build, RNF-05) |
| Firebase emulators | `npm run emulators` (Auth + Firestore, project `demo-castros`; needs Java 25+, `firebase-tools` is a devDependency) |
| Admin scripts (owner's PC only, [runbooks](docs/06-operations/runbooks.md)) | `node scripts/admin/set-owner-claim.ts --emulator --email <e>` · `node scripts/admin/revoke-sessions.ts --emulator` · `node scripts/admin/restore-backup.ts --file <f> --emulator` (`--project <id>` with a temporary key for real projects) |
| Dart packages | `packages/castros_contracts`: `dart pub get` · `dart analyze --fatal-infos` · `dart format --set-exit-if-changed .` · `packages/castros_core` (Flutter): `flutter pub get` · `flutter analyze --fatal-infos` · `dart format --set-exit-if-changed .` · Flutter is at `C:\Users\Thinkpad\dev\flutter\bin` |
