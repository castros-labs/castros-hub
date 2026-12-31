# Requisitos Não Funcionais globais — `RNF`

> Válidos para as 5 peças (Hub, castros-finance, Castro's Tech, Castro's Test, site público), salvo indicação em contrário. Cada RNF tem uma **métrica** e uma **forma de verificação**.

## Custo e quotas

| ID | Requisito | Métrica / limite | Verificação |
|---|---|---|---|
| **RNF-01** | Custo operacional **0 €/mês**, sem método de pagamento associado a nenhuma conta (Firebase, Google Cloud, GitHub). A única despesa é a renovação anual do domínio `castrosfix.pt`. | Projetos em **Spark** e sem *billing account* ligada. | Revisão trimestral na consola ([quotas](../06-operations/quotas.md)). |
| **RNF-02** | Utilização normal bem dentro das quotas do Spark. | ≤ 30% das quotas diárias (≈ 15 000 leituras e 6 000 escritas por dia). Os dashboards leem **resumos mensais**, não transações. | Painel *Usage* do Firebase; alerta manual mensal. |

## Desempenho

| ID | Requisito | Métrica / limite | Verificação |
|---|---|---|---|
| **RNF-03** | Registo rápido de uma despesa na castros-finance. | **≤ 3 toques** e **< 10 s** (entidade conhecida, categoria automática). | Teste de usabilidade cronometrado (5 execuções). |
| **RNF-04** | Arranque a frio das apps Flutter. | **< 2 s** até ao primeiro ecrã útil, num Android de gama média, em build *release*. | `flutter run --profile` e métricas do Android Vitals. |
| **RNF-05** | Carregamento do Hub. | **LCP < 2,5 s** em 4G; bundle inicial **< 300 KB gzip** (código dividido por módulo). | Lighthouse CI no PR e verificação de tamanho do bundle no CI. |
| **RNF-06** | Importação de um relatório QR. | **< 3 s** desde a leitura até à pré-visualização. | Teste instrumentado com um payload de 60 testes. |

## Offline e disponibilidade

| ID | Requisito | Métrica / limite | Verificação |
|---|---|---|---|
| **RNF-07** | **Offline-first** na castros-finance e na castro's tech: criar, editar e consultar sem rede, com sincronização automática. **O Hub consulta sem rede e grava só com ligação**: cada mudança é confirmada pelo servidor na hora, e sem rede os botões de gravar ficam desligados. Conflitos resolvidos por **"última escrita ganha"**. Contadores com `FieldValue.increment`. | 100% das operações de criação e edição das apps disponíveis offline (exceto a numeração definitiva de WO, que fica pendente). | Testes com o dispositivo em modo de avião. |
| **RNF-08** | Cada sessão da **Castro's Test** funciona 100% offline. O APK traz um catálogo base embutido. | Nenhuma chamada de rede obrigatória durante uma sessão. | Teste num dispositivo sem Wi-Fi nem SIM, numa primeira instalação. |
| **RNF-09** | A disponibilidade depende do Firebase e do Google. Não há SLA próprio. Os crons toleram atrasos. | Os jobs são idempotentes e toleram até 1 h de atraso ou uma execução saltada. | Revisão dos workflows. |

## Precisão e dados

| ID | Requisito | Métrica / limite | Verificação |
|---|---|---|---|
| **RNF-10** | Dinheiro em **cêntimos inteiros** (`*Cents`). Quantidades fracionárias e preços unitários de ativos em **micros** (×10⁶, `*Micros`). Nunca `double` para dinheiro. Quando há divisão, o arredondamento é *half-even* (o Round Up usa `ceil`). | 0 campos monetários de vírgula flutuante nos contratos. | Validação por JSON Schema e lint de tipos. |
| **RNF-11** | Datas de calendário como texto `AAAA-MM-DD`; meses como `AAAA-MM`; instantes como `Timestamp`. Fuso de referência `Europe/Lisbon`. | — | Testes unitários na mudança de hora e na viragem do mês. |

## Segurança

| ID | Requisito | Métrica / limite | Verificação |
|---|---|---|---|
| **RNF-12** | Acesso a dados só com a claim `owner` (provider `google.com`). O **bot** acede apenas aos caminhos explicitamente permitidos. Por defeito, tudo é negado. | 100% dos caminhos cobertos por testes de regras (permitir e negar). | `@firebase/rules-unit-testing` no CI. |
| **RNF-13** | **Nenhum segredo no repositório.** Secret scanning com *push protection*. Actions fixadas por SHA. Nenhum `pull_request_target`. | 0 alertas abertos. | Separador *Security* do GitHub e Dependabot. |
| **RNF-14** | Hub com **CSP restritiva**. API keys restritas por *referrer* (web) e por *package + SHA-1* (Android). OAuth do Drive limitado a `drive.file`. | — | Revisão de cabeçalhos (securityheaders) e da consola da Google Cloud. |
| **RNF-15** | **Biometria e `FLAG_SECURE` obrigatórios na castros-finance.** Na Castro's Tech, ambos são opcionais (`FLAG_SECURE` desligado por defeito). | — | Teste manual: sem screenshots e conteúdo oculto nas apps recentes. |
| **RNF-16** | O **payload do QR é input não confiável**: validação por JSON Schema, limites de tamanho, strings limpas e CRC32. Nunca é interpretado como HTML ou código. | Rejeita 100% dos payloads inválidos do conjunto de testes de *fuzzing*. | Testes unitários do codec e testes de *fuzzing*. |

## Privacidade e RGPD

| ID | Requisito | Métrica / limite | Verificação |
|---|---|---|---|
| **RNF-17** | **Zero dados reais** nos repositórios, fixtures, seeds e screenshots. Única exceção: os contactos do dono no ficheiro de configuração do `castros-site`, que são públicos no próprio site. | — | Revisão de PR (checklist). |
| **RNF-18** | A **Castro's Test não tem telemetria** e só usa a rede para `catalog-*.json` e `version.json`. Não recolhe identificadores do dispositivo (IMEI, número de série). | 0 SDKs de analytics ou crash reporting no APK. | Inspeção das dependências e do manifest (permissões). |
| **RNF-19** | Minimização de dados: anonimização de clientes sem WO há mais de 5 anos (ação manual no Hub), Web Push com texto genérico, EXIF de GPS removido, token de emparelhamento opaco. | — | Testes da função de anonimização. |

## Usabilidade, acessibilidade e localização

| ID | Requisito | Métrica / limite | Verificação |
|---|---|---|---|
| **RNF-20** | **WCAG 2.1 AA** no Hub, no `/check` e no site público: contraste, navegação por teclado, rótulos e foco visível. | 0 violações graves no axe. | `@axe-core/playwright` nos smoke tests. |
| **RNF-21** | Toda a interface em **PT-PT**, com formatos `pt-PT` (`1 234,56 €`, `dd/MM/yyyy`). | — | Revisão de strings (sem texto em inglês visível ao utilizador). |
| **RNF-22** | Tema **Claro / Escuro / Sistema** no Hub e nas apps Flutter. | — | Snapshots visuais nos dois temas. |

## Manutenibilidade e qualidade

| ID | Requisito | Métrica / limite | Verificação |
|---|---|---|---|
| **RNF-23** | Testes: cobertura **≥ 80% na camada de domínio**; testes de regras; snapshots dos PDFs; smoke tests Playwright nos fluxos críticos do Hub. | Cobertura reportada no CI; o PR falha abaixo do limite. | Jobs `test` no CI. |
| **RNF-24** | **Fronteiras de domínio** verificadas no CI: nenhum import entre `finance` e `tech` (Hub: `eslint-plugin-boundaries`; Flutter: `import_lint`). | 0 violações. | Job `lint`. |
| **RNF-25** | **Contratos JSON Schema** como fonte única. Os tipos Dart e TypeScript são gerados a partir deles, e o CI falha se o código gerado divergir. | — | Job `contracts` (gera e faz `git diff --exit-code`). |
| **RNF-26** | Conventional Commits, SemVer e trunk-based. | — | `commitlint` e regras de proteção (*rulesets*) do branch `main`. |

## Portabilidade

| ID | Requisito | Métrica / limite | Verificação |
|---|---|---|---|
| **RNF-27** | castros-finance e Castro's Tech: Android **8.0+ (API 26)**. Castro's Test: o **mínimo suportado pela versão estável do Flutter** à data do R3, para cobrir equipamentos antigos. O valor fica fixado no ADR do R3. | — | Matriz de emuladores no CI. |
| **RNF-28** | PWA do Hub e `/check`: Safari iOS **16.4+** (necessário para Web Push), mais as duas últimas versões do Chrome, do Edge e do Firefox. | — | Smoke tests manuais por release. |

## Observabilidade, backups e automação

| ID | Requisito | Métrica / limite | Verificação |
|---|---|---|---|
| **RNF-29** | **Crashlytics** na castros-finance e na Castro's Tech. **Zero telemetria** na Castro's Test. As falhas de workflows chegam por email (comportamento por defeito do GitHub). | — | Consola do Crashlytics e separador Actions. |
| **RNF-30** | Backups: **RPO ≤ 7 dias** (semanal; a cache offline reduz a perda real), **RTO ≤ 4 h** com a ferramenta de reposição. Teste de reposição **trimestral**. | — | [Runbook RB-05](../06-operations/runbooks.md#rb-05--quarterly-restore-drill). |
| **RNF-31** | Os crons agendados têm `workflow_dispatch` e um job de **keepalive** (o GitHub desativa crons de repos públicos após 60 dias sem atividade). | 0 crons desativados. | Verificação mensal do separador Actions. |
| **RNF-32** | As ações sensíveis ficam num registo de **auditoria append-only**. | 100% das ações listadas no RF-HUB-38. | Testes de integração. |
