# 00 — Overview

## 1. Vision

**castros-labs** replaces two complex spreadsheets (personal finance and a repair hobby) with a small, professional-grade ecosystem. The ecosystem must:

- run **24/7 from any device** at **0 € per month**;
- keep **personal money and hobby money strictly separated**;
- diagnose devices under repair **offline, with no login**, and attach the report to the right work order through a QR code;
- double as a **public portfolio** of clean architecture across two stacks (Flutter/Dart and React/TypeScript).

## 2. Scope

| In scope | Out of scope (for now) |
|---|---|
| Single owner (one Google account) | Multi-user, sharing, roles beyond `owner` and `bot` |
| — | AI agents (invoice extraction in Finance, conversational WO management in Tech): future exploration, see [roadmap](07-roadmap.md#future-ideas--ai-agents-exploration) |
| Android apps (Flutter) + Hub as installable PWA (also the iOS path) | Native iOS distribution (paid Apple program). SideStore is optional (R6). |
| Manual entry, recurring "pending" items, opening balances | Bank synchronisation, CSV import, migration of the legacy spreadsheets |
| ETFs, Certificados de Aforro, PPR, Desafio, Calculadora | Crypto, per-category budgets, multi-currency |
| Repair WOs, parts, simple stock, two informative PDFs | Certified invoicing, VAT, a registered business |
| Public site: prices, quote requests, repair tracking, reviews, before/after photos | Online payments, blog, tips, client accounts, third-party analytics |
| Android test app + web `/check` for iOS and laptops | iOS native test app, GPS/SIM/barometer/magnetometer tests (post-MVP) |

## 3. Hard constraints

1. **0 € / month, no payment method on any account** → Firebase **Spark** only (Auth, Firestore, Hosting). No Cloud Functions, no Cloud Storage, no Cloud Scheduler.
2. **Files live in the owner's Google Drive** (scope `drive.file`).
3. **Server-side scheduling** = GitHub Actions cron on public repos.
4. **Public repositories** → no secrets, no real data, least-privilege CI credentials.
5. **Owner uses Windows and Android today** and plans to move to iOS later, without a Mac and without paying Apple.

## 4. Actors

| Actor | Description | Authentication |
|---|---|---|
| **Owner** | The only human user. Uses the Hub, castros-finance and Castro's Tech. | Google Sign-In + custom claim `owner=true` |
| **Client** | Repair customer. Never sees personal data of others. Receives PDFs over WhatsApp or email; on the public site, asks for a quote, follows a repair and leaves a review. | None (a link or a contact, never an account) |
| **Visitor** | Anyone who opens the public site. | None |
| **Device under test** | A client's phone, tablet or laptop running Castro's Test (APK or `/check`). | None (read-only public catalog) |
| **Bot** | GitHub Actions automation: quotes, catalog export, generic Web Push. | Firebase email/password user with claim `role=bot`, restricted by rules |
| **External services** | Google Drive API, Yahoo Finance (unofficial) plus a fallback quote source, Web Push services (Apple, Google, Mozilla). | Varies |

## 5. Solution at a glance

- **castro's hub** (`castros-hub`): React + Vite + TypeScript SPA/PWA on Firebase Hosting (`castros-hub.web.app`). Modules: Finance, Tech, Test. A second Hosting site (`castros-check.web.app`) serves `/check`, the APK and the published catalogs.
- **castros-finance** and **Castro's Tech**: Flutter Android apps, offline-first, biometric lock (mandatory in finance, optional in tech).
- **Castro's Test**: Flutter Android APK (sideloaded or via `adb`), no auth and no telemetry, with an embedded baseline catalog. Produces a compact QR (`CT1:` + deflate + Base45).
- **Cloud Firestore**: one production project (`castros-labs-prod`) plus one development project (`castros-labs-dev`). Root collections: `finance`, `tech`, `testCatalog`, `bridge`, `notifications`, `audit`, `system`.
- **Public site** (`castros-site`): static pages at `castrosfix.pt`, edited and published from the Hub. Everything a visitor can read or write lives in a separate Firebase project, `castros-labs-public` ([ADR-0015](adr/0015-public-site-separate-project.md)).
- **GitHub Actions**: CI/CD, hourly catalog export, daily quotes, daily generic push, keepalive.

---

## 6. Glossário (PT-PT)

| Termo | Definição |
|---|---|
| **Acerto com terceiros** | Movimento que regista dinheiro adiantado por/para outra pessoa (ex.: Familiar A). Usa `thirdPartyId` + `sharePct` e é neutro nos relatórios. |
| **Adiantamento (cartão)** | Pagamento antecipado do cartão de crédito a partir da conta à ordem, a qualquer momento do ciclo, para libertar plafond. É uma transferência neutra. |
| **`accountingMonth` (mês de imputação)** | Mês (`AAAA-MM`) a que um movimento conta nos relatórios. Nos cartões de crédito é o mês do pagamento do extrato, independentemente da `transactionDate`. |
| **Buffer operacional** | Saldo mínimo configurável por conta (ex.: 500 €) que a Calculadora de Alocação nunca considera excedente. |
| **Calculadora de Alocação** | Cálculo de fim de mês: liquidez acima dos buffers, menos compromissos mensais (Desafio, Fundo de Emergência, CA, PPR), igual a excedente (ou défice) para reforço de ETFs. |
| **Catálogo de testes (`catalogVersion`)** | Lista publicada e imutável de testes e perfis da Castro's Test. Cada publicação incrementa a versão, e o QR referencia-a. |
| **Certificados de Aforro (CA)** | Produto de poupança do Estado (Série F). Registado por lote, com capitalização trimestral líquida de IRS (28%). |
| **Desafio (52 semanas)** | Poupança progressiva: a semana *n* vale `n × (meta anual / 1378)`, agrupada por mês, com checkbox de conclusão. |
| **Emparelhamento** | Leitura opcional, pela Castro's Test, de um QR mostrado pela Castro's Tech com um token opaco da WO. Associa o relatório à WO certa. |
| **Fecho de extrato** | Dia 15/16 em que o ciclo do cartão termina (compras de 16 do mês anterior a 15 do mês atual). Despoleta o lembrete de pagamento. |
| **IUC** | Imposto Único de Circulação. Prazo anual por veículo, com alertas aos 30, 15 e 7 dias. |
| **Multibanco** | Rede portuguesa de pagamentos e levantamentos. Aqui designa a conta à ordem e os pagamentos com cartão de débito. |
| **Ponte (`bridge`)** | Coleção de eventos pendentes criados pela Tech (pagamentos de WO, compras de peças) que a Finance confirma com 1 toque, numa categoria neutra. |
| **Pedido de orçamento (`lead`)** | Formulário enviado por um visitante do site público. Converte-se em cliente + WO ou é apagado ao fim de 90 dias. |
| **PPR** | Plano Poupança Reforma. Entrega mensal fixa e lembrete no dia 28 para registar juros ou o saldo. |
| **Round Up** | Arredondamento ao euro seguinte das despesas pagas com o cartão da Corretora A ou da Corretora B. A diferença é investida (espelho do arredondamento real). |
| **WO (Work Order / Ordem de Trabalho)** | Processo de reparação `WO-0001`. Ciclo de 7 estados mais 2 laterais. Tem número provisório `WO-TMP-xxxx` quando é criada offline. |
