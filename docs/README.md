# Documentation index — castros-labs

This folder holds the **global** documentation of the ecosystem. Each app repo holds its own domain requirements under `docs/`.

| # | Document | Language | Content |
|---|---|---|---|
| 00 | [Overview & glossary](00-overview.md) | EN + PT | Vision, scope, constraints, actors, glossary |
| 01 | [Requirements (cross-cutting)](01-requirements/README.md) | PT | US/RF transversais, RNF globais, matriz de rastreabilidade |
| 02 | [Architecture](02-architecture/) | EN | [C4 L1](02-architecture/c4-context.md) · [C4 L2](02-architecture/c4-containers.md) · [C4 L3 Hub](02-architecture/c4-components-hub.md) · [C4 L3 Test](02-architecture/c4-components-test.md) |
| 03 | [Data](03-data/) | EN | [Domain model](03-data/domain-model.md) · [Firestore schema](03-data/firestore-schema.md) · [Security rules](03-data/security-rules.md) · [Indexes](03-data/indexes.md) |
| 04 | [Flows](04-flows/README.md) | EN | Sequence, activity and state diagrams for the cross-cutting flows |
| 05 | [Security](05-security.md) | EN | Threats, controls, secrets, privacy (GDPR) |
| 06 | [Operations](06-operations/) | EN | [Environments](06-operations/environments.md) · [CI/CD](06-operations/ci-cd.md) · [Backups](06-operations/backups.md) · [Quotas](06-operations/quotas.md) · [Runbooks](06-operations/runbooks.md) |
| 07 | [Roadmap](07-roadmap.md) | EN | Release order R0–R6 and the site phases S0–S2 (no dates) and future ideas |
| 08 | [Daily dashboards](08-daily-dashboards.md) | EN | The "Hoje" screen of the Hub, Finance, Tech and the Hub Test module |
| — | [ADRs](adr/README.md) | EN | Architecture Decision Records 0001–0016 |
| — | [Contracts](../contracts/README.md) | EN | JSON Schema shared by Dart and TypeScript |

## Where domain requirements live

| Domain | Repo | Key documents |
|---|---|---|
| Personal finance | [`castros-finance/docs`](https://github.com/castros-labs/castros-finance/tree/main/docs) | Accounts, credit card cycle, categorisation, Round Up, investments, Desafio, Calculadora, warranties, vehicles |
| Repair hobby | [`castros-tech/docs`](https://github.com/castros-labs/castros-tech/tree/main/docs) | WO lifecycle, parts, stock, payments, bridge (producer side), PDFs |
| Diagnostics | [`castros-test/docs`](https://github.com/castros-labs/castros-test/tree/main/docs) | Test catalog, session states, QR payload spec, `/check` web |
| Public site | [`castros-site/docs`](https://github.com/castros-labs/castros-site/tree/main/docs) | Pages, publishing, quote requests, reviews, repair tracking, statistics |

## Requirement ID scheme

| Prefix | Meaning | Example |
|---|---|---|
| `US-<APP>-NN` | User story | `US-HUB-03` |
| `RF-<APP>-NN` | Functional requirement | `RF-HUB-12` |
| `RNF-NN` | Non-functional requirement (global, shared by all apps) | `RNF-07` |
| `TC-<APP>-NN` | Test case (traceability) | `TC-HUB-12` |
| `ADR-NNNN` | Architecture decision | `ADR-0003` |

`<APP>` is one of `HUB`, `FIN`, `TECH`, `TEST`, `SITE`.

## Diagram conventions

- 100% [Mermaid](https://mermaid.js.org/), rendered natively by GitHub. C4 diagrams use Mermaid's (experimental) `C4Context` / `C4Container` / `C4Component` syntax.
- Firestore paths use `monospace`. Collection and field names are always English `camelCase`.
- Money is always **integer cents** (`amountCents`). Fractional quantities are **integer micros** (×10⁶).
