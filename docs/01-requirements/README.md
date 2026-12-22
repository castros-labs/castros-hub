# 01 — Requisitos (transversais e globais)

Esta pasta contém os requisitos que **não pertencem a uma única app**:

| Documento | Conteúdo |
|---|---|
| [cross-cutting-requirements.md](cross-cutting-requirements.md) | User Stories (`US-HUB-NN`) e Requisitos Funcionais (`RF-HUB-NN`) transversais: autenticação, sessão, shell do Hub, Google Drive e fila de uploads, ponte Tech→Finance, pipeline do catálogo, cotações, notificações, backups, auditoria e módulo Site |
| [non-functional-requirements.md](non-functional-requirements.md) | Requisitos Não Funcionais globais (`RNF-NN`), válidos para as 5 peças |
| [traceability.md](traceability.md) | Matriz `US → RF → Caso de Teste` dos requisitos transversais |

Os requisitos de domínio vivem em cada repositório:

- **Finanças pessoais** (incluindo os ecrãs do módulo Finance no Hub): [`castros-finance/docs`](https://github.com/castros-labs/castros-finance/tree/main/docs)
- **Reparações** (incluindo os ecrãs do módulo Tech no Hub): [`castros-tech/docs`](https://github.com/castros-labs/castros-tech/tree/main/docs)
- **Diagnóstico**, gestão do catálogo no Hub e `/check`: [`castros-test/docs`](https://github.com/castros-labs/castros-test/tree/main/docs)
- **Site público** (páginas, formulários e regras das avaliações e do acompanhamento): [`castros-site/docs`](https://github.com/castros-labs/castros-site/tree/main/docs)

## Convenções

- **Prioridade (MoSCoW):** `M` (Must), `S` (Should), `C` (Could). `W` (Won't) não é listado.
- **Entrega:** a release do [roadmap](../07-roadmap.md) em que o requisito fica disponível (`R0`–`R6`) ou a fase do site público (`S0`–`S2`).
- **Critérios de aceitação:** em lista verificável. O formato Gherkin é usado apenas nos fluxos críticos com regras de negócio complexas (cartão de crédito, categorização, Round Up e leitura do QR), que estão documentados nos repositórios de domínio.
