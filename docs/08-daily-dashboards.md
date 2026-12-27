# 08 — Daily dashboards ("Hoje")

> Requirements: RF-HUB-41…43, 51…52, RF-FIN-76, RF-TECH-90…92, RF-TEST-71…72. Detailed KPIs: [castros-finance net worth & dashboards](https://github.com/castros-labs/castros-finance/blob/main/docs/04-domain/net-worth-and-dashboards.md) · [castros-tech dashboards & alerts](https://github.com/castros-labs/castros-tech/blob/main/docs/04-domain/dashboards-alerts.md).

Every app opens on a **"Hoje"** screen that answers two questions, in this order:

1. **What needs my attention today?** Items that require an action, each one tappable to the filtered list where it can be solved.
2. **How am I doing?** A few numbers for the current month compared with the previous one.

Full analysis (12-month charts, drill-downs) stays in the Hub dashboards of each module. "Hoje" is short, fast and works offline.

## Common rules

| Rule | Detail |
|---|---|
| Order | "Atenção" first, then the month, then shortcuts. On a phone, the first screen shows the attention list and at most 4 other cards |
| Empty is good | When nothing needs attention, the card says "Nada pendente" (not hidden), so the owner knows it was checked |
| Tap-through | Every number opens the list behind it, with the same filter (e.g. "3 por pagar" → WOs delivered with payment ≠ paid) |
| Data | Only aggregates (`summaries`, counters), the copy on the device and small indexed queries; **≤ 30 document reads** per normal open; no full scans. Reference data comes from the local copy, and only its changes are read ([Changes only](03-data/firestore-schema.md)). The first open on a device, after signing out or after something was deleted reads everything once |
| Offline | Rendered from the local cache in < 1 s; a "atualizado às hh:mm" label shows freshness |
| Privacy | No client names in notifications. In castros-finance, an eye button on Início replaces the amounts of that screen with "•••"; the choice stays on the device. In castros-tech, which is used next to clients, the amounts and the name of the top referrer are hidden on every opening, and the eye shows them until the app is left |
| Customisation | Cards can be hidden and reordered per app (`system/settings.dashboards.{app}`); the "Atenção" card is always first and cannot be hidden. Both apps and the Hub have it |
| Same day last month | The current month so far is compared with the previous month **up to the same day**. On the last day of the month, or on a day that the previous month does not have, with the whole previous month (`finance-month-comparison.json`, `comparisons` of `tech-profit.json`) |
| Available balance | Cash and current accounts that are not archived. Emergency fund, broker and credit card debt are left out |
| Same numbers everywhere | Each figure comes from the same rule as its vector (`finance-*.json`, `tech-*.json`), so the app, the Hub and the PDFs never disagree |

## Hub — "Hoje" (landing page, all modules)

> **State (R2):** the page has "Atenção" with Finance, Tech, the messages of the site and the backup, the cards of Finance and Tech, and "Estado do sistema" with the last backup. "Personalizar" hides and reorders the cards (`system/settings.dashboards.hub`: `finance`, `tech`, `system`). Test, quote requests, reviews, workflows and quotas join with their modules. A recurring transaction that uses something archived or deleted appears as "por rever".

```mermaid
flowchart TB
  subgraph att["Atenção hoje (all modules, most urgent first)"]
    direction LR
    A1["Finance: pendentes · alertas ≤ 7 dias"]
    A2["Tech: prontas por levantar · por pagar · encomendas atrasadas · reclamações paradas · sessões de teste abertas"]
    A4["Site: mensagens por responder · pedidos de orçamento · avaliações por moderar"]
    A3["Sistema: movimentos da ponte por confirmar · uploads pendentes · backup com mais de 7 dias"]
  end
  subgraph month["Este mês"]
    direction LR
    F["Finance<br/>saldo disponível · gastos vs. mês anterior · taxa de poupança"]
    T["Tech<br/>WOs entregues · faturação · lucro · por receber"]
    S["Test<br/>sessões importadas · canceladas · catálogo vN"]
  end
  subgraph sys["Estado do sistema"]
    direction LR
    Y1["Último backup"]
    Y2["Workflows (cotações, catálogo, push)"]
    Y3["Quotas do dia"]
  end
  att --> month --> sys
```

| Card | Content | Source |
|---|---|---|
| Atenção hoje | Now: the setup wizard until it is finished (one line), card statements to pay (one line per card), pendings (one line), recurring transactions to review (one line), the next 7 days, one line per subject of the Tech, as in its app, the messages without an answer and the lack of a backup for more than 7 days. Merged list from all modules, sorted by urgency (overdue → today → this week), with the module colour (Finance emerald, Tech blue, Test amber) | `notifications/main/items` due ≤ 7 days, WOs and claims of the local copy, bridge `pending`, upload queue, `system/settings.lastBackupAt` |
| Finance | Available balance, spending this month vs. the same day last month, savings rate | `summaries` of this month and the previous one, accounts |
| Tech | Delivered, revenue and profit vs. the same day last month, and the amount due now, all visible. The WOs by status are in the Tech module | WOs and `overheadExpenses` of the local copy ([profit](https://github.com/castros-labs/castros-tech/blob/main/docs/04-domain/pricing-payments-profit.md#profit)) |
| Test | Test sessions imported and cancelled this month, open sessions, published catalog version | `testSessions` (indexed by status), `testCatalog/published` |
| Site | Messages without an answer: only the count, one read, online only. Quote requests waiting for an answer, reviews to moderate, visits in the last 7 days, unpublished changes | Public project: `leads`, `reviews` (pending), `siteStats` (7 documents), `site/draft`. If the public project is unreachable, the card says so and the rest of the page is unaffected |
| Estado do sistema | Last backup (Drive or downloaded), last run of each workflow, today's Firestore reads vs. quota | `system/*` |

Reads of a normal open: 15, plus one per pending, at least one (`finance/main`, `tech/main`, `system/settings`, accounts, statements, recurring, payment methods, categories, third parties, WOs, claims and `overheadExpenses` one each, two summaries, the count of messages). Worked out from the queries. Creating a month that is due costs a few more, only on that day (the template, what it uses, one receipt and one transaction per month). The emulator, with a year of fictitious data, confirmed that the reference data reads only its changes. From the local copy, without a connection, the page opened in 0.6 s.

## Castro's Tech app — "Hoje"

The Tech app opens on **Hoje**; the Bancada is the next tab.

> **State (R2):** quote requests join with S2, test sessions and "Importar relatório" with R3.

| Card | Content |
|---|---|
| **Atenção** | Pedidos de orçamento do site · Prontas por levantar (≥ 7 days highlighted) · Entregues por pagar · Sinais por devolver · Encomendas atrasadas · Peças previstas para hoje · Reclamações ao fornecedor paradas · Sessões de teste abertas · WOs paradas · Canceladas com peças por decidir |
| Bancada | Count per status, **Aguarda Reparação** highlighted (ready to work on), oldest WO in each column |
| Este mês | Delivered, revenue, net profit and average profit per WO vs. the same day last month; amount due now |
| Recomendações | New clients this month and how many came by recommendation; top referrer among the new clients of the year. Opens the ranking |
| Atalhos | Nova WO · Importar relatório · Novo gasto (consumíveis & ferramentas) |

It reads one document (`system/settings`) more than the bench: the rest is already on the phone. Its notifications are in [dashboards & alerts](https://github.com/castros-labs/castros-tech/blob/main/docs/04-domain/dashboards-alerts.md#notifications).

## castros-finance app — "Início"

Already defined by RF-FIN-38; aligned with the common rules by RF-FIN-76.

| Card | Content |
|---|---|
| **Atenção** | Pendentes (recorrentes por confirmar, movimentos da ponte, extratos de cartão por pagar) · próximos 7 dias (recorrentes, pagamentos de cartão, garantias, IUC, inspeções, seguros) |
| Saldos | Available balance, accounts carousel, debt and available limit of each card |
| Este mês | Income, spending, savings rate vs. the same day last month; top 3 spending categories |
| Investimento | Round Up of the month and its total; Desafio of the week (amount due, R4) |
| Registo rápido | Prominent button (unchanged) |

## Castro's Test — no dashboard on the device

Castro's Test runs on **clients' devices** and keeps nothing between sessions ([privacy](https://github.com/castros-labs/castros-test/blob/main/docs/04-domain/privacy-and-cleanup.md)), so it has no dashboard by design: its home screen is the pairing + profile screen. Its day-to-day view lives in the **Hub Test module**:

| Card | Content | Source |
|---|---|---|
| Sessões de teste | Open (with age), imported and cancelled this month, cancellation reasons | `tech/main/testSessions` |
| Testes que mais falham | Top 5 failed tests in the last 90 days, by device category | Imported diagnostics (aggregated in `testCatalog/stats/months/{YYYY-MM}` on import) |
| Catálogo | Published version, draft with unpublished changes (yes/no), last publication | `testCatalog/*` |
| App | Latest APK version and SHA-256, last `version.json` deploy | `system/settings.testApp` |
