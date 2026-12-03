# Free-tier quotas and budget

> Limits as documented by Google/GitHub at the time of writing (Nov 2026). **Re-check them at each release**: free tiers change. Spark never bills. When a daily quota runs out, the service stops answering until the reset (midnight Pacific time).

## Firebase Spark

| Product | Spark limit | Expected use (single owner) | Headroom |
|---|---|---|---|
| Firestore storage | 1 GiB | < 20 MB after 5 years | > 50× |
| Firestore reads | 50 000 / day | ~1 500–4 000 / day (listeners + dashboards from summaries) | > 10× |
| Firestore writes | 20 000 / day | ~100–400 / day (each transaction batch ≈ 4–6 writes) | > 50× |
| Firestore deletes | 20 000 / day | < 50 / day | large |
| Firestore egress | 10 GiB / month | < 200 MB | large |
| Hosting storage | 10 GB | Hub + check + APK (~30 MB) + catalogs | large |
| Hosting transfer | 360 MB / day | Hub loads (cached by the SW) + a few APK downloads (~25 MB each) | Watch on days with several APK installs |
| Authentication | Free for Google / email providers | 2 users (owner, bot) | — |
| Cloud Functions, Cloud Storage, Scheduler, managed export | **Not available on Spark** | Not used (by design) | — |

**Biggest risk:** a bug that creates a listener loop or recomputes dashboards from raw transactions. Mitigations: dashboards read `summaries/*` and `monthlyStats/*`, listeners are scoped to the visible month, and a reads counter in the Hub's debug panel (dev builds).

## Other services

| Service | Limit | Use |
|---|---|---|
| GitHub Actions (public repos, standard runners) | Free, no minute cap | CI + 4 scheduled jobs |
| Scheduled workflows | Disabled after **60 days without repository activity** (public repos) | `keepalive` job (RB-06) |
| GitHub Releases | Files up to 2 GB | APKs |
| Google Drive API | Generous per-user quotas; files count toward the owner's 5 TB plan | Invoices, photos, PDFs, backups |
| Yahoo Finance (unofficial) | Unknown and may change; may return 429 for datacenter IPs | ~2 calls/day. Fallback source |

## Monthly check (5 minutes)

- [ ] Firebase console → Usage: peaks below 30% of the daily quotas (RNF-02)
- [ ] Billing: **no billing account linked** (RNF-01)
- [ ] GitHub Actions: no disabled workflows, no failed scheduled runs
- [ ] Hosting: transfer graph normal
