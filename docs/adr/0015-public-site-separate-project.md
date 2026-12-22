# ADR-0015 — Public site in its own repository and Firebase project

- Status: Accepted
- Date: 2026-12-22

## Context

The repair hobby gets a public site, `castrosfix.pt`: prices, contacts, quote requests, repair tracking, reviews and before/after photos. It must cost 0 €, use no cookies and be managed entirely from the Hub.

Until now nobody but the owner and the bot could reach Firestore. A public site needs visitors without an account to write (requests, reviews, visit counters) and to read (one repair). Two problems follow:

- **Quota.** Spark quotas are per project. A flood of public requests against `castros-labs-prod` would stop the Hub, Finance and Tech from syncing until the next day.
- **App Check.** It would filter most of that traffic, but it is enforced for the whole Firestore of a project, so the Hub, both apps and the bot would need it too. Its web provider, reCAPTCHA, sets a cookie.

## Decision

1. **A separate repository**, `castros-site`: Astro + TypeScript, static pages. Only the forms, the tracking page and the visit counter talk to Firestore.
2. **A separate Firebase project** for everything public: `castros-labs-public` (prod) and `castros-labs-public-dev` (dev), both Spark, Firestore Native in `eur3`, without Google Analytics. It holds the site content, gallery, requests, invites, reviews, tracking and counters, and the Hosting site `castrosfix`.
3. **No App Check and no cookies.** The [rules of the public project](../../firebase/public/firestore.rules) are the protection: exact fields and sizes, no lists for visitors, one review per invite, 50 requests and 2000 counted visits a day, and a switch (`site/settings.formsOpen`) that is off by default.
4. **The Hub and Castro's Tech open a second Firebase app** named `public`, with its own Auth and Firestore. The Google credential of the normal sign-in also signs in there. The `owner` claim is set once per project.
5. **Publishing needs no credential to read.** The Hub writes an immutable version, the job in `castros-site` reads it like any visitor, builds and deploys with a keyless Hosting account ([ADR-0014](0014-keyless-hosting-deploys.md)) that belongs to the public project and therefore cannot touch the Hub.
6. **The forms stay closed in production until the Grande teste final**: a real request would be real client data. Until then "Pedir orçamento" opens WhatsApp.

[ADR-0003](0003-single-project-logical-isolation.md) stays in force. It decides how Finance and Tech share the private project; no private data moves here.

## Consequences

Positive:

- Abuse of the site can never exhaust the quota of the owner's apps, and a mistake in the public rules cannot expose finance or client records.
- The private rules do not change.
- The site has no cookies, no third-party scripts and no consent banner.

Negative:

- No batch spans two projects. Every write to the public project is therefore repeatable: whole documents with fixed ids, and conversions that reuse the request's id ([flow](../04-flows/seq-lead-to-wo.md)).
- Two more projects to set up, one more session to keep signed in, `revoke-sessions` to run twice.
- Rules cannot limit by IP address. A deliberate attack can still spend the public project's daily quota: forms and tracking stop until the reset, the static pages stay up.
- The public project does hold some personal data: name and contact of whoever asks for a quote, for 90 days at most, readable only by the owner.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Public collections in `castros-labs-prod`, strict rules only | Same protection, but an attack would stop the owner's apps |
| Same project with App Check | Needs App Check in every client and in the bot, and brings the reCAPTCHA cookie |
| Contact only by WhatsApp and e-mail | No structured requests, no tracking, no verified reviews |
| A form service or a paid backend | Client data at another company, or a monthly cost |
