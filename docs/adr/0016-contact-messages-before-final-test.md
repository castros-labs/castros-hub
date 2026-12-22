# ADR-0016 — Contact messages open before the final test

- Status: Accepted
- Date: 2026-12-22

## Context

The printed cards already lead to `castrosfix.pt`, and the owner wants visitors to write from the contact page without WhatsApp, a phone call or their own e-mail program. The site has nowhere to send a text: Firestore, Auth and the Site module of the Hub were planned for S1, and every form for S2, closed until the Grande teste final ([ADR-0015](0015-public-site-separate-project.md), point 6).

A real message is real personal data: a name, an e-mail or a phone number, and whatever the visitor writes. The project rule is "no real data in any environment until the final test passes".

## Decision

1. **Contact messages open as soon as they work**, before the final test. This is the only client data allowed earlier. It amends point 6 of ADR-0015, which stays in force for quote requests, reviews and tracking.
2. **A type of its own**, [`site-message`](../../contracts/site-message.schema.json), and not a quote request (`lead`): no device, no conversion into a work order, no link to Castro's Tech.
3. **Its own collections and switch** in the public project: `messages`, `messageLimits` (50 a day) and `site/settings.messagesOpen`, off when missing. Opening the messages never opens the other forms, and a flood of one never closes the other.
4. **Read only in the Hub** (RF-HUB-55), whose public Firestore cache lives in memory. Messages are deleted 90 days after they arrive and are never part of a backup.
5. **Before opening**: the rules are checked in the emulator, the page and the Hub are tried end to end, the privacy page is online (RF-SITE-35), and one fictitious message goes through in production.
6. Only `castros-labs-public` is set up now. Development uses the emulators; `castros-labs-public-dev` still waits for S1.

## Consequences

Positive:

- Visitors without WhatsApp can write, at no cost, without cookies and without a third party.
- The second Firebase app, the double sign-in and the public rules are proved early, with little data at stake.

Negative:

- Personal data is handled before the full test suite exists. What limits it: few fields, one reader, 90 days, one switch.
- No notification: the owner has to open the Hub. The page tells visitors to use WhatsApp when it is urgent. Web Push arrives with the notifications of the Hub.
- The 90 days depend on the owner opening the page, because Spark has no scheduled job that may delete here. The Hub should be opened at least once a month.
- The Hub in production has to be ready (claim, sign-up off) sooner than R1 needs it.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Wait for the final test | The cards are already in people's hands |
| A form service that forwards to e-mail | Client data at another company, and an account and a key to look after |
| `mailto:` or a prefilled WhatsApp text | Does not send from the site, and needs an app the visitor may not have |
| Reuse `leads` | Would open the quote requests too, with fields that make no sense for a question |
