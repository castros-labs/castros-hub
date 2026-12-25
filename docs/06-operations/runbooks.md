# Runbooks

> Short, repeatable procedures. Admin SDK scripts live in `scripts/admin/` and **only run on the owner's PC**. They are TypeScript run directly by Node (`node scripts/admin/<script>.ts`, Node ≥ 24, no `tsx`). They refuse to run in CI, without `GOOGLE_APPLICATION_CREDENTIALS`, or against a project other than `castros-labs-dev` / `castros-labs-prod`.
>
> **Rehearse on the emulators first:** `npm run emulators`, then add `--emulator` instead of `--project` (no key needed; it uses the `demo-castros` project).

## RB-01 — Grant the owner claim (one-time)

1. In the Google Cloud console of the target project, create a temporary service-account key with the role *Firebase Authentication Admin*, and download it to an encrypted folder.
2. Set `GOOGLE_APPLICATION_CREDENTIALS=<path>` and run `node scripts/admin/set-owner-claim.ts --project castros-labs-prod --email <owner@gmail.com>`.
3. The script checks that the account signs in with Google, sets `{owner: true}` and writes the audit entry `ownerClaim`. Running it again changes nothing.
4. **Delete the key** in the console and on disk.
5. In the Hub, sign out and back in, then confirm access.

## RB-02 — Create or recreate the bot user

1. Firebase console → Authentication → add user `bot+<env>@<owner-domain-or-gmail-alias>` with a 64-char random password.
2. Run `node scripts/admin/set-owner-claim.ts --bot --project … --email …` (sets `{role: "bot"}`; the account must sign in with a password), following the same key procedure as RB-01.
3. Save `BOT_EMAIL` / `BOT_PASSWORD` in the GitHub environment (`dev` or `production`).
4. Run `update-quotes` manually and check the rules allow only the expected paths (job log).

## RB-03 — Revoke all sessions

1. Temporary key as in RB-01 → `node scripts/admin/revoke-sessions.ts --project castros-labs-prod` (every account with the owner claim; `--email` for one). It writes the audit entry `securitySetting`.
2. Run it again with `--project castros-labs-public`: sessions belong to each project.
3. Within about 1 h, every device must sign in again (the Hub checks the token when the tab comes back to the foreground, so usually sooner). Mobile apps wipe their local cache when they detect the revocation.
4. Change the Google account password and review Google's security page (devices, third-party access).
5. Delete the key.

## RB-04 — Rotate CI credentials

| Credential | Steps |
|---|---|
| Bot password | Console → reset password → update the GitHub Secret → run each scheduled workflow once |
| Hosting SA | Nothing to rotate: it has no key ([RB-11](#rb-11--set-up-keyless-hosting-deploys-once-per-project)). On suspicion, disable the Workload Identity provider or the service account |
| VAPID keys | Generate a new pair → update the secret and `VITE_VAPID_PUBLIC_KEY` → deploy the Hub → every device re-subscribes (Settings → Notificações) |

## RB-05 — Quarterly restore drill

1. Hub → Definições → Cópia de segurança → "Descarregar" (production).
2. "Verificar uma cópia" on that file. It must say that it is whole.
3. Sign out of the apps that use `castros-labs-dev`, so that none sends old changes. Check that the project is empty (or reset it with `firebase firestore:delete --all-collections --project dev`; there is no way back).
4. `node scripts/admin/restore-backup.ts --file <file> --project castros-labs-dev` (temporary dev key, as in RB-01). It must end with ✓ in every collection. If it stops half way, go back to step 3.
5. Open the Hub pointed at dev. Spot-check: account balances, the latest 5 transactions, one WO with diagnostics, the latest catalog version.
6. Delete the temporary key and the downloaded file. `castros-labs-dev` now has a copy of production: reset it when the check is done.
7. Record the date and duration in `docs/06-operations/restore-log.md`. The target is under 4 h (RNF-30).

**After a real loss**, the same steps with the project that was lost: the script asks for its name when it is production. Give the owner claim again if the account is new (RB-01).

## RB-06 — Scheduled workflows keepalive

GitHub disables cron workflows in public repositories after 60 days without repository activity.

- `keepalive.yml` runs weekly and calls the GitHub REST API `PUT /repos/{owner}/{repo}/actions/workflows/{id}/enable` for each scheduled workflow. It uses the default `GITHUB_TOKEN` with `actions: write`, and makes no commits.
- Monthly check: Actions tab, no workflow marked "disabled".
- If one is disabled anyway: Actions → workflow → "Enable workflow", then run it manually.

## RB-07 — Android signing keystore

- Generated once per app (`keytool -genkeypair … -keyalg RSA -keysize 4096 -validity 10000`).
- Stored as `ANDROID_KEYSTORE_B64` + passwords in GitHub Secrets **and** in an encrypted offline backup (password manager attachment + USB key).
- Once a year, check that the backup decrypts and that its SHA-1 fingerprint matches the one in the Google Cloud API key restrictions.
- If it is lost, updates of installed APKs are impossible. Users would have to uninstall and reinstall.

## RB-08 — Publish the test catalog immediately

1. Hub → Test → "Publicar versão" (creates version *n*).
2. "Publicar agora" opens the `publish-catalog` workflow. Click "Run workflow".
3. Check `https://castros-check.web.app/catalog/catalog-latest.json` shows `catalogVersion: n`.

## RB-09 — A Spark quota is exhausted

1. Symptom: Firestore errors `resource-exhausted`. Apps keep working offline from the cache.
2. Firebase console → Usage: identify the product and the time of the spike.
3. Look for a runaway listener or loop (Hub debug panel, Crashlytics). Hotfix and deploy.
4. The service recovers at the daily reset. Pending offline writes sync automatically.
5. **Do not** link billing to "fix" it (RNF-01).

## RB-10 — Deploy Firestore rules and indexes

CI never deploys rules or indexes: its service account only has *Firebase Hosting Admin* ([ADR-0006](../adr/0006-least-privilege-automation.md)). The owner deploys them from the PC, signed in with `npx firebase login`.

1. Start from a clean checkout of `main` (`git worktree add ../castros-hub-deploy origin/main`), so no uncommitted rules go out.
2. `npm ci`, then `npx firebase deploy --only firestore:rules,firestore:indexes --project dev --config firebase/firebase.json`.
3. Check the Hub against `castros-labs-dev` (owner signs in, another account gets "Sem acesso").
4. Repeat with `--project prod`, then remove the worktree.

The public project has its own files: same steps with `--config firebase/public/firebase.json`, whose aliases `dev` and `prod` point to `castros-labs-public-dev` and `castros-labs-public`.

## RB-11 — Set up keyless Hosting deploys (once per project)

Lets `deploy.yml` act as `hosting-deployer` without a key ([ADR-0014](../adr/0014-keyless-hosting-deploys.md)). Run it in [Cloud Shell](https://shell.cloud.google.com) as the owner, once for each project. No billing account is needed.

```bash
# dev:  P=castros-labs-dev;  E=dev
# prod: P=castros-labs-prod; E=production
P=castros-labs-dev; E=dev
REPO_ID=1482506284 # castros-labs/castros-hub; the id survives renames
N=$(gcloud projects describe "$P" --format='value(projectNumber)')
SA="hosting-deployer@$P.iam.gserviceaccount.com"

gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com \
  cloudresourcemanager.googleapis.com firebasehosting.googleapis.com --project "$P"
gcloud iam service-accounts describe "$SA" --project "$P" >/dev/null 2>&1 ||
  gcloud iam service-accounts create hosting-deployer --project "$P" --display-name "Hosting deployer (GitHub Actions)"
gcloud projects add-iam-policy-binding "$P" --member "serviceAccount:$SA" \
  --role roles/firebasehosting.admin --condition None
gcloud iam workload-identity-pools create github --project "$P" --location global --display-name "GitHub Actions"
gcloud iam workload-identity-pools providers create-oidc castros-hub --project "$P" --location global \
  --workload-identity-pool github --issuer-uri https://token.actions.githubusercontent.com \
  --attribute-mapping "google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" \
  --attribute-condition "assertion.repository_id == '$REPO_ID' && assertion.ref == 'refs/heads/main' && assertion.environment == '$E'"
gcloud iam service-accounts add-iam-policy-binding "$SA" --project "$P" --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/github/attribute.repository_id/$REPO_ID"
```

Check: `gcloud iam service-accounts keys list --iam-account "$SA" --managed-by user` lists nothing. To cut access at once, disable the provider or the service account.

A new provider takes a few minutes to work. Until then the deploy fails with *The target service indicated by the "audience" parameters is invalid*: run it again.

**For the public site**, the same block runs against the public project, with the repository `castros-site` instead of `castros-hub`: `P=castros-labs-public; E=production` (and `P=castros-labs-public-dev; E=dev` from S1), `REPO_ID=1507228061`, and `castros-site` as the provider name in `create-oidc`. The account of one project has no access to the other.

## RB-12 — Set up a public project

Once for `castros-labs-public`, with the contact messages ([ADR-0016](../adr/0016-contact-messages-before-final-test.md)), and once for `castros-labs-public-dev`, in S1 ([ADR-0015](../adr/0015-public-site-separate-project.md)).

1. Firestore: create the database in **Native mode, `eur3`** first, then deploy the rules and indexes (RB-10).
2. Authentication → Google: enable it, and add the **web client ID of the matching private project** under *Safelist client IDs from external projects*. The same sign-in then works in both.
3. Register the web app (Hub), put its three values in the variables `VITE_PUBLIC_FIREBASE_*` of the GitHub environment and deploy the Hub. In S2, register the Android app (Tech). Do **not** add the SHA-1 of Tech here: a package + SHA-1 pair can exist in one Google project only, and it belongs to the private one.
4. Sign in once from the Hub, so that the account exists, then grant the claim (RB-01) with `--project castros-labs-public`. `castros-labs-public-dev` is added to the script in S1. Then press "Ligar ao site" again.
5. Turn off self-service sign-up.
6. Restrict the API keys: the Hub address for the web key ([list](environments.md#addresses-of-the-web-keys); the site uses none), the Tech packages for the Android key.
7. Check: the Hub's Site module opens, and another Google account is refused.
8. Turn on "Receber mensagens do site", send a fictitious message from the contact page, read it in the Hub and delete it. **Only then** publish the site with the form.

## RB-13 — Close the site's forms, or withdraw something published

**Abuse, or a quota running out:**

1. Hub → Site → turn off "Receber mensagens do site" (`site/settings.messagesOpen`) for the contact page, or "Formulários abertos" (`site/settings.formsOpen`) for the rest. What is off is refused at once. The page offers WhatsApp instead.
2. Firebase console of `castros-labs-public` → Usage: identify what is growing. The owner's apps are not affected.
3. Delete the false messages or requests in the Hub. Turn the switch on again when the traffic is normal. **Do not** link billing (RNF-01).

**A visitor asks to delete a message:** Hub → Site → Mensagens → Apagar. Delete the answer too, in the e-mail or in WhatsApp.

**A client withdraws a review or a photo:**

1. Hub → Site → Avaliações or Trabalhos → remove, reason "Pedido do cliente".
2. "Publicar site", then run the `deploy` workflow of castros-site by hand instead of waiting for the hour.
3. The Hub deletes the document and the older versions, which are public too. Check the page.
