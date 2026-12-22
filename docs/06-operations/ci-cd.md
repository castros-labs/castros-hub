# CI/CD

> GitHub Actions on public repositories (free standard runners). All third-party actions are **pinned by commit SHA**. No `pull_request_target`. Secrets live in GitHub **environments** (`dev`, `production`), so only the deploy and scheduled jobs can read them.

## Pipeline per repository

```mermaid
flowchart LR
  subgraph PR["Pull request"]
    L[lint<br/>+ boundaries] --> T[test<br/>unit + coverage ≥ 80% domain]
    T --> R[rules-test<br/>emulator]
    T --> C[contracts<br/>generate + diff]
    T --> B[build]
    B --> P[preview channel<br/>Hub only]
    B --> E[e2e smoke<br/>Playwright + axe<br/>Hub only]
  end
  subgraph Main["merge to main"]
    D1[deploy dev<br/>hosting] --> D2{approval<br/>production}
    D2 --> D3[deploy prod]
  end
  subgraph Tag["tag vX.Y.Z"]
    RL[release build<br/>signed APK / AAB] --> GR[GitHub Release<br/>+ SHA-256]
  end
  PR --> Main
  Main -.-> Tag
```

## Workflows

| Repo | Workflow | Trigger | Main steps |
|---|---|---|---|
| castros-hub | `ci.yml` | PR, push | lint (ESLint + boundaries), typecheck, unit tests (Vitest), rules tests (emulator), contracts check, build hub + check, bundle size budget, Lighthouse CI |
| castros-hub | `e2e.yml` | PR | Emulator Suite + Playwright smoke (login/lock, create transaction, create WO, import QR) + axe |
| castros-hub | `deploy.yml` | push to `main` | Deploy dev (hosting `hub`) → approval → deploy prod, signed in with GitHub OIDC, no key ([ADR-0014](../adr/0014-keyless-hosting-deploys.md)). Each environment has its own queue: an approval that is still open never holds back dev, and a newer version replaces the one waiting for approval. Rules and indexes are deployed by the owner ([RB-10](runbooks.md#rb-10--deploy-firestore-rules-and-indexes)), because the CI service account only has *Firebase Hosting Admin* ([ADR-0006](../adr/0006-least-privilege-automation.md)) |
| castros-hub | `publish-catalog.yml` | cron `17 * * * *` + dispatch | Bot reads published versions → build `check` site + APK → deploy `hosting:check` if the hash changed |
| castros-hub | `update-quotes.yml` | cron `45 17 * * 1-5` + dispatch | Bot reads `activeTickers` → Yahoo / fallback → write quotes |
| castros-hub | `daily-push.yml` | cron `0 8 * * *` + dispatch | Bot reads schedule + subscriptions → generic Web Push |
| castros-hub | `keepalive.yml` | cron weekly | Keeps scheduled workflows enabled (see RB-06) |
| castros-finance / castros-tech | `ci.yml` | PR, push | `dart format --set-exit-if-changed`, `flutter analyze`, `import_lint` boundaries, unit + widget tests, coverage, contracts check |
| castros-finance / castros-tech | `release.yml` | tag `vX.Y.Z` | Build signed APK (prod flavor) → GitHub Release |
| castros-test | `ci.yml` | PR, push | As above, plus QR codec vectors and fuzz tests |
| castros-test | `release.yml` | tag `vX.Y.Z` | Signed APK → GitHub Release (picked up by `publish-catalog` in the hub repo) |
| castros-site | `ci.yml` | PR, push | Typecheck, lint, build, first-visit size budget, contracts copy check |
| castros-site | `deploy.yml` | push to `main` (S0); + cron `37 * * * *` + dispatch (S1) | Reads the published version without an account, stops if that version and commit are already online, builds, deploys to the site `castrosfix` with GitHub OIDC ([flow](../04-flows/seq-site-publish.md)) |
| castros-site | `keepalive.yml` | cron weekly (S1) | Same as in the hub (RB-06); a workflow can only re-enable those of its own repository |
| all | Dependabot, CodeQL, secret scanning | GitHub-native | — |

## Branching and releases

- **Trunk-based:** short branches `feat/<scope>-<desc>` and `fix/<scope>-<desc>`, squash-merged into `main`. No long-lived `develop` branch.
- **Rulesets on `main`** (ruleset `main` in each repository): PR required (squash only, no approval count: there is a single maintainer), required status checks, linear history, no force-push or deletion. Required checks: castros-hub `contracts`, `hub`, `core`; castros-finance and castros-tech `ci`. Organization admins can bypass, for emergencies only.
- **Environments:** `production` in every repository (the owner is the required reviewer; deployments from `main`, and from `v*` tags in the app repositories), plus `dev` in castros-hub. In castros-site, `production` accepts only `main` and has **no reviewer**: the content was already approved with "Publicar site" and the code with the merge, and an approval every hour would stop the publication. Firebase web config values are environment **variables** (`VITE_*`), not secrets.
- **Conventional Commits** (checked with `commitlint`), e.g. `feat(finance): round up per payment method`.
- **SemVer tags** per repo (`v1.4.0`). Release notes are generated from commits. Android `versionCode` = `major*10000 + minor*100 + patch`.
- **Hub releases** are continuous (each merge deploys). Tags are optional milestones (`hub-v1.0.0` = end of R1).

## Quality gates

| Gate | Threshold | Blocks merge |
|---|---|---|
| Domain test coverage | ≥ 80% lines (`domain/`, `lib/domain/`) | ✔ |
| Rules tests | 100% pass | ✔ |
| Contracts generated code | No diff | ✔ |
| Boundaries lint | 0 violations | ✔ |
| Hub bundle (initial) | < 300 KB gzip | ✔ |
| Lighthouse (Hub) | Performance ≥ 90, Accessibility ≥ 95 | ⚠ warning |
| axe (E2E) | 0 serious/critical | ✔ |
