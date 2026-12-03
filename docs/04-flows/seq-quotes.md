# Flow — Daily quote update (GitHub Actions as bot)

> No Cloud Functions or Cloud Scheduler on Spark, so a scheduled GitHub Actions job writes the quotes. The job signs in as the **bot**: rules let it read only `finance/market.activeTickers` and write only `finance/market/quotes/*` ([ADR-0006](../adr/0006-least-privilege-automation.md)).

## Sequence

```mermaid
sequenceDiagram
  autonumber
  participant GH as GitHub Actions (update-quotes)
  participant AU as Firebase Auth
  participant FS as Firestore
  participant Y as Yahoo Finance (unofficial)
  participant F as Fallback quote source
  participant APP as castros-finance / Hub

  Note over GH: cron "45 17 * * 1-5" (UTC) + workflow_dispatch
  GH->>AU: signInWithEmailAndPassword(BOT_EMAIL, BOT_PASSWORD)
  AU-->>GH: ID token {role: bot}
  GH->>FS: get finance/market
  FS-->>GH: activeTickers ["VWCE.DE", …]
  loop each ticker (sequential, 2 s apart)
    GH->>Y: GET /v8/finance/chart/{ticker}?range=5d&interval=1d
    alt 200 and sane price
      Y-->>GH: regularMarketPrice, currency, regularMarketTime
    else 429 / 5xx / malformed / price jump over 25%
      GH->>F: GET quote {ticker}
      F-->>GH: price, currency, date
    end
    GH->>GH: priceMicros = round(price × 10^6), check currency == EUR
    GH->>FS: set quotes/{ticker} {priceMicros, currency, asOf, source, fetchedAt: serverTimestamp()}
    Note right of FS: Rules: bot + ticker in activeTickers + exact keys
  end
  GH->>GH: Summary in job log (no amounts of the owner — only prices)
  FS-->>APP: Snapshot → holdings revalued locally (quantity × price)
  APP-->>APP: Mark "desatualizada" if asOf is more than 3 business days old
```

## Robustness rules

| Risk | Mitigation |
|---|---|
| Yahoo has no official API and may block datacenter IPs | Fallback source behind the same adapter interface. The source actually used is recorded in `source` |
| Wrong prices (bad tick, currency change) | Sanity checks: price > 0, currency `EUR`, change below 25% versus the stored quote (otherwise use the fallback, or skip and flag) |
| A missed run (GitHub cron delay or skip) | Idempotent; the next run catches up. The UI shows the price date |
| Cron disabled after 60 days without commits | `keepalive` job ([runbook RB-06](../06-operations/runbooks.md#rb-06--scheduled-workflows-keepalive)) |
| Bot credential leak | Limited to these paths by rules; rotation in [runbook RB-04](../06-operations/runbooks.md#rb-04--rotate-ci-credentials) |
| Positions exposed | The bot never sees quantities or values. `activeTickers` is a plain list of public tickers |
