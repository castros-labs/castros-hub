# Free-tier quotas and budget

> Limits as documented by Google/GitHub at the time of writing (Nov 2026). **Re-check them at each release**: free tiers change. Spark never bills. When a daily quota runs out, the service stops answering until the reset (midnight Pacific time).

## Firebase Spark

| Product | Spark limit | Expected use (single owner) | Headroom |
|---|---|---|---|
| Firestore storage | 1 GiB | < 20 MB after 5 years | > 50× |
| Firestore reads | 50 000 / day | ~1 500–4 000 / day (listeners + dashboards from summaries) | > 10× |
| Firestore writes | 20 000 / day | ~100–400 / day (each transaction batch ≈ 5–7 writes, receipt included) | > 50× |
| Firestore deletes | 20 000 / day | < 50 / day | large |
| Firestore egress | 10 GiB / month | < 200 MB | large |
| Hosting storage | 10 GB | Hub + check + APK (~30 MB) + catalogs | large |
| Hosting transfer | 360 MB / day | Hub loads (cached by the SW) + a few APK downloads (~25 MB each) | Watch on days with several APK installs |
| Authentication | Free for Google / email providers | 2 users (owner, bot) | — |
| Cloud Functions, Cloud Storage, Scheduler, managed export | **Not available on Spark** | Not used (by design) | — |

**Biggest risk:** a bug that creates a listener loop or recomputes dashboards from raw transactions. Mitigations: the Finance dashboards read `summaries/*`, the Tech works out its profit from the copy on the device, listeners are scoped to the visible month, both apps read only the changes of their reference collections, the "Hoje" of the Tech reads one document of its own, and a reads counter in the Hub's debug panel (dev builds).

## Firebase Spark — public project

Separate quotas ([ADR-0015](../adr/0015-public-site-separate-project.md)): whatever happens here never affects the table above.

| Product | Spark limit | Expected use | What bounds it |
|---|---|---|---|
| Firestore writes | 20 000 / day | < 100 / day | 2000 counted visits, 50 messages and 50 requests a day in the rules. **One write per visit**, never per page ([rules of the counter](https://github.com/castros-labs/castros-site/blob/main/docs/04-domain/statistics.md)) |
| Firestore reads | 50 000 / day | < 500 / day | Pages are static. A tracking lookup is 1 read, a message or a request at most 3 in the rules, the Mensagens page of the Hub 50, the publishing job 24 a day when nothing changed |
| Firestore storage | 1 GiB | < 50 MB | Photos ≤ 200 KB each |
| Hosting transfer | 360 MB / day | < 20 MB / day | Home page on a phone ≤ 500 KB with every photo (RF-SITE-38; 236 KB today), so at least 700 first visits a day. Photos load only when they come into view |

**What this does not cover:** rejected requests still cost reads in the rules, and rules cannot limit by IP. A deliberate attack can spend the day's quota. Runbook: RB-13.

## Other services

| Service | Limit | Use |
|---|---|---|
| GitHub Actions (public repos, standard runners) | Free, no minute cap | CI + 4 scheduled jobs here, plus the hourly site publication in `castros-site` |
| Scheduled workflows | Disabled after **60 days without repository activity** (public repos) | `keepalive` job (RB-06) |
| GitHub Releases | Files up to 2 GB | APKs |
| Google Drive API | Generous per-user quotas; files count toward the owner's 5 TB plan | Invoices, photos, PDFs, backups. A repair with 20 photos (≈ 300 KB each) and 4 PDFs (≈ 20 KB each) is about 6 MB |
| Yahoo Finance (unofficial) | Unknown and may change; may return 429 for datacenter IPs | ~2 calls/day. Fallback source |

## Monthly check (5 minutes)

- [ ] Firebase console → Usage: peaks below 30% of the daily quotas (RNF-02)
- [ ] Billing: **no billing account linked**, in all four projects (RNF-01)
- [ ] GitHub Actions: no disabled workflows, no failed scheduled runs
- [ ] Hosting: transfer graph normal
