# Requisitos transversais — `US-HUB` / `RF-HUB`

> Âmbito: tudo o que é partilhado entre apps ou que o Hub assegura para o ecossistema. Os ecrãs de domínio do Hub (Finance, Tech, Test) estão especificados nos repositórios de domínio.

## Resumo por épico

| Épico | US | RF | Release |
|---|---|---|---|
| E1 — Autenticação e sessão | US-HUB-01…03 | RF-HUB-01…05 | R0 |
| E2 — Shell, navegação e PWA | US-HUB-04…05 | RF-HUB-06…10 | R0 (PWA iOS completa em R5) |
| E3 — Google Drive e fila de uploads | US-HUB-06…07 | RF-HUB-11…18, 40 | R1 (base e faturas da Finance); R2 (Tech); R4 (garantias) |
| E4 — Ponte Tech → Finance | US-HUB-08 | RF-HUB-19…22 | R2 |
| E5 — Pipeline de publicação do catálogo | US-HUB-09 | RF-HUB-23…25 | R3 |
| E6 — Cotações | US-HUB-10 | RF-HUB-26…28 | R4 |
| E7 — Notificações | US-HUB-11 | RF-HUB-29…32 | R4 (locais); R5 (Web Push) |
| E8 — Backups e reposição | US-HUB-12 | RF-HUB-33…37 | R1 (manual); R5 (automático e cifrado) |
| E9 — Auditoria | US-HUB-13 | RF-HUB-38…39 | R1 |
| E10 — Dashboards diários ("Hoje") | US-HUB-14 | RF-HUB-41…43 | R1 (base); cresce com cada módulo |
| E11 — Módulo Site | US-HUB-15…18 | RF-HUB-44…55 | S0 (44 e 55, mensagens de contacto); S1 (conteúdos e publicação); S2 (pedidos, avaliações, trabalhos, estatísticas) |

---

## E1 — Autenticação e sessão

### US-HUB-01 — Entrar com a minha conta Google · `M` · R0

**Como** dono, **quero** entrar com a minha conta Google **para** aceder aos meus dados em qualquer dispositivo, sem gerir mais uma password.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-01** | O Hub, a castros-finance e a Castro's Tech autenticam com **Google Sign-In** (Firebase Auth). O acesso a dados exige a custom claim `owner == true` e o provider `google.com`. | • Uma conta Google sem a claim vê o ecrã "Sem acesso" e a sessão é terminada.<br>• Nenhuma leitura de dados é tentada antes de a claim ser validada no ID token.<br>• O login funciona no Chrome, no Edge, no Safari (iOS 16.4+) e no Android. |
| **RF-HUB-02** | A claim `owner` é definida **uma única vez** por um script local (`scripts/admin/set-owner-claim.ts`, Admin SDK), executado no PC do dono e **nunca** no CI. | • O script recusa correr sem `GOOGLE_APPLICATION_CREDENTIALS` local.<br>• O script é idempotente e escreve um registo em `audit/`.<br>• A chave do Admin SDK não é guardada no repositório nem nos GitHub Secrets. |

### US-HUB-02 — Bloquear após inatividade sem perder dados offline · `M` · R0

**Como** dono, **quero** que o Hub bloqueie ao fim de 30 minutos sem atividade **para** proteger os dados num browser deixado aberto, sem perder a cache offline.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-03** | O Hub mostra um **ecrã de bloqueio** ao fim de 30 min de inatividade (configurável entre 5 e 120 min). Desbloqueia com reautenticação Google. | • O conteúdo fica oculto (sem dados visíveis por trás do bloqueio).<br>• A cache do Firestore e a fila de uploads são preservadas.<br>• Contam como atividade: teclado, rato, toque e foco da janela. |
| **RF-HUB-04** | **"Terminar sessão"** faz `signOut`, `clearIndexedDbPersistence` e limpa a fila local. | • Se houver uploads ou escritas pendentes, pede confirmação e indica quantos se perdem.<br>• Depois de terminar sessão, o IndexedDB do domínio não contém documentos do Firestore. |

### US-HUB-03 — Terminar todas as sessões remotamente · `S` · R0

**Como** dono, **quero** revogar todas as sessões **para** me proteger se perder um dispositivo.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-05** | O script local `revoke-sessions` revoga os refresh tokens do dono (Admin SDK). As apps detetam `auth/user-token-expired` e exigem novo login. Nas apps móveis, a deteção de revogação limpa também a cache local. | • Em menos de 1 h (expiração do ID token), nenhum dispositivo antigo consegue ler dados.<br>• O passo a passo está no [runbook](../06-operations/runbooks.md#rb-03--revoke-all-sessions). |

## E2 — Shell, navegação e PWA

### US-HUB-04 — Alternar entre módulos · `M` · R0

**Como** dono, **quero** alternar entre Finance, Tech e Test no topo do Hub **para** gerir tudo num só portal.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-06** | Seletor de módulo no topo, com **cor de destaque própria** por módulo. A última rota visitada em cada módulo é preservada; a app abre sempre no "Hoje" (RF-HUB-41). | • Trocar de módulo não recarrega a app.<br>• Cada módulo é carregado em *lazy loading* (chunk próprio). |
| **RF-HUB-07** | Tema **Claro / Escuro / Sistema**, persistido por dispositivo. | • A opção "Sistema" segue `prefers-color-scheme` em tempo real.<br>• O contraste cumpre WCAG 2.1 AA nos dois temas. |
| **RF-HUB-08** | Formatação **PT-PT**: `1 234,56 €`, datas `dd/MM/yyyy`, fuso `Europe/Lisbon`. | • Testes unitários cobrem a formatação de valores negativos, zero e milhares. |

### US-HUB-05 — Instalar o Hub como app (iPhone e Android) · `M` · R0/R5

**Como** dono, **quero** instalar o Hub no ecrã inicial **para** o usar como app no iPhone sem pagar à Apple.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-09** | PWA com `manifest.webmanifest`, ícones e um service worker que guarda o *app shell* em cache. Firestore com `persistentLocalCache` (multi-tab). Layout *mobile-first*. | • Lighthouse PWA "installable".<br>• Sem rede, o Hub abre e mostra os dados já em cache. |
| **RF-HUB-10** | Indicador de **estado de sincronização**: online/offline e número de escritas e uploads pendentes. | • Há sempre uma indicação visível quando existem dados ainda por sincronizar. |

## E3 — Google Drive e fila de uploads

### US-HUB-06 — Guardar faturas e fotos no meu Drive, organizadas · `M` · R1

**Como** dono, **quero** que os anexos fiquem no meu Google Drive, em pastas previsíveis, **para** os encontrar mesmo fora das apps.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-11** | Autorização OAuth incremental com o scope **`drive.file`**, pedida só no primeiro anexo. Ecrã de consentimento em estado **"Em produção"**. | • Nenhum outro scope do Drive é pedido.<br>• A autorização não expira ao fim de 7 dias (a app não está em modo "Testing"). |
| **RF-HUB-12** | As pastas são criadas a pedido: `castro's labs/Finance/Receipts/{ano}/{mês}/` ([ADR-0012](../adr/0012-on-device-receipt-reading.md)), `castro's labs/Finance/Warranties/{ano}/`, `castro's labs/Tech/WO/{woNumber}/`, `castro's labs/Tech/Stock/{ano}/`, `castro's labs/Tech/Consumiveis/{ano}/`, `castro's labs/Backups/`. Os IDs das pastas ficam em `system/settings.driveFolders`. O projeto de desenvolvimento usa `castro's labs (dev)`, porque o Drive é o mesmo. | • Uma pasta nunca é procurada pelo nome depois de criada (usa sempre o ID guardado).<br>• Se a pasta for apagada no Drive, ou estiver no lixo, é recriada e o ID atualizado.<br>• Dois dispositivos que criem a mesma pasta ao mesmo tempo ficam com uma só. |
| **RF-HUB-13** | No Firestore guarda-se apenas a referência `DriveFileRef`: `fileId`, `webViewLink`, `mimeType`, `sha256`, `name`, `sizeBytes`, `uploadedAt`. | • O conteúdo binário nunca vai para o Firestore. |
| **RF-HUB-14** | **Deduplicação** por `sha256` dentro da mesma pasta. | • Anexar duas vezes o mesmo ficheiro reutiliza o `fileId` existente. |
| **RF-HUB-15** | **Compressão no cliente**: lado maior até 1600 px, JPEG com qualidade 80, metadados EXIF de GPS removidos. PDFs não são alterados. **Faturas:** conta a largura e não o lado maior, porque um talão comprido ficaria ilegível: lado menor até 1240 px e até 800 KB por página, com qualidade entre 80 e 50. | • Uma foto de 12 MP fica com menos de 800 KB.<br>• O ficheiro final não contém coordenadas GPS. |

### US-HUB-07 — Anexar offline e enviar mais tarde · `M` · R1

**Como** dono, **quero** anexar fotos sem rede **para** não interromper uma receção de equipamento na bancada.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-16** | **Fila local persistente**: Drift + WorkManager (condição "com rede") no Android (R1), IndexedDB na web (R2, com as fotografias das WO). Até lá, o Hub envia na hora e só com rede. Estados `queued → uploading → done / failed`. Retry exponencial, até 5 tentativas. | • A fila sobrevive ao fecho da app e ao reinício do dispositivo.<br>• Um item `failed` pode ser repetido ou descartado manualmente. |
| **RF-HUB-17** | (R2) Na PWA (o Safari não tem Background Sync) há um botão **"Enviar pendentes (n)"**, porque renovar o token OAuth exige um gesto do utilizador. | • O contador está visível no indicador do RF-HUB-10. |
| **RF-HUB-18** | Uploads de uma WO com número provisório (`WO-TMP-xxxx`) **esperam pelo número definitivo** antes de criar a pasta. | • Nenhuma pasta `WO-TMP-*` é criada no Drive. |
| **RF-HUB-40** | **Vídeos** (vídeo da avaria, nas reclamações da Tech): sem compressão e sem a localização, a data e o telemóvel da gravação, até 200 MB, **upload resumível** do Drive (retoma a partir do último bloco enviado), por defeito só em Wi-Fi (`WorkManager` com rede não medida; escolha de cada telemóvel), numa tarefa à parte para não atrasar as fotos; na PWA, envio manual com aviso do tamanho. | • Cortar a rede a meio de um vídeo de 150 MB e voltar retoma sem recomeçar.<br>• Com dados móveis e a opção ativa, o vídeo fica "À espera de Wi-Fi" e já pode ser partilhado. |

## E4 — Ponte Tech → Finance

### US-HUB-08 — Ver na Finance o dinheiro do hobby, sem escrever duas vezes · `M` · R2

**Como** dono, **quero** que os pagamentos de WO e as compras do hobby feitas com dinheiro pessoal apareçam na Finance para confirmar **para** manter os saldos certos sem misturar o resultado do hobby com as minhas despesas.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-19** | A Castro's Tech cria eventos em `bridge/main/events/{eventId}` com **ID determinístico**: `wo-{woId}-pay-{n}` (`n` único, para dois telemóveis sem rede não escolherem o mesmo), `wo-{woId}-ret-{n}` (portes de devolução), `wo-{woId}-rfd-{n}` (reembolso do fornecedor), `part-{partId}`, `part-{partId}-ret` / `-rfd` / `-retrfd` (RMA: portes de envio, reembolso da peça, reembolso dos portes), `ovh-{expenseId}`, `stk-{movementId}`. Cada evento leva uma `fundingKey` (origem ou destino do dinheiro, definida na Tech) e nunca um ID de conta da Finance. | • Repetir a criação offline não cria duplicados (o mesmo ID é sobrescrito com o mesmo conteúdo).<br>• A Tech não lê nem escreve fora de `tech/*` e `bridge/*` (verificado pelo CI de fronteiras). |
| **RF-HUB-20** | A castros-finance (e o Hub) lista os eventos `pending`, faz o mapeamento `fundingKey → accountId` (nas definições da Finance) e pré-preenche a categoria neutra **"castro's tech"**. Confirmação com 1 toque (cria uma transação com `bridgeEventId` e muda o evento para `confirmed`) ou "Ignorar" (`dismissed`), **só com rede**. Depois de confirmado, na Finance só se muda a conta. | • Confirmar é atómico (transação no servidor: movimento + evento + resumo mensal + saldo).<br>• O mesmo evento nunca conta duas vezes, e um que mudou desde que o dono o viu não é confirmado com o valor antigo.<br>• Uma `fundingKey` sem mapeamento obriga a escolher a conta e propõe guardar o mapeamento. |
| **RF-HUB-21** | Se um movimento já confirmado for alterado ou anulado na Tech, é gerado um **evento de estorno** `{eventId}-rev-{k}`, de sentido inverso. Os eventos **nunca são apagados**. | • O estorno também fica pendente na Finance.<br>• Se ainda estava `pending`, o mesmo evento é atualizado, ou passa a `dismissed` se o movimento for anulado.<br>• O estorno fica registado em `audit/`. |
| **RF-HUB-22** | As transações com `bridgeEventId` **afetam os saldos e o património líquido**, mas são **excluídas** de "Rendimentos vs. Gastos" e da Taxa de Poupança. | • Os resumos mensais registam-nas em `neutralCents`, nunca em `incomeCents` ou `expenseCents`. |

## E5 — Pipeline de publicação do catálogo de testes

### US-HUB-09 — Publicar o catálogo para os dispositivos em teste · `M` · R3

**Como** dono, **quero** publicar as alterações do catálogo **para** que a Castro's Test as receba sem dar acesso ao Firestore a dispositivos de clientes.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-23** | "Publicar" no módulo Test cria um **snapshot imutável** em `testCatalog/published/versions/{n}`, com `n = último + 1` numa transação. O snapshot leva índices de teste estáveis e um `checksum` SHA-256. A publicação é registada em `audit/`. | • As regras impedem qualquer `update` ou `delete` de uma versão.<br>• O snapshot é válido contra [`test-catalog.schema.json`](../../contracts/test-catalog.schema.json). |
| **RF-HUB-24** | O workflow **`publish-catalog`** (cron de hora a hora mais `workflow_dispatch`) autentica-se como **bot**, lê todas as versões, gera `catalog-v{n}.json`, `catalog-latest.json` e `version.json`, monta o site `check` (build do `/check` mais o APK da última release do `castros-test`) e faz o deploy com a conta de serviço restrita ao Hosting. | • Sem alterações (hash igual ao último deploy), não há deploy.<br>• Ficheiros `catalog-v{n}.json` com `Cache-Control: immutable`; `catalog-latest.json` e `version.json` com `no-cache`. |
| **RF-HUB-25** | O botão **"Publicar agora"** abre a página do workflow no GitHub (dispatch manual). O Hub não guarda nenhum token do GitHub. | • O link aponta para o workflow certo, no repositório certo. |

## E6 — Cotações

### US-HUB-10 — Ver o valor atual dos meus ETFs automaticamente · `M` · R4

**Como** dono, **quero** que as cotações se atualizem sozinhas **para** ver a mais-valia sem consultar a corretora.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-26** | A Finance mantém `finance/market.activeTickers`: apenas os tickers com quantidade > 0, **sem quantidades nem valores**. | • Vender a posição toda remove o ticker na escrita seguinte. |
| **RF-HUB-27** | O workflow **`update-quotes`** corre nos dias úteis às ~18:30 de Lisboa (depois do fecho da Xetra). Lê `activeTickers` como bot, consulta a Yahoo Finance (endpoint *chart*), recorre a uma fonte alternativa em caso de 429 ou erro, e escreve em `finance/market/quotes/{ticker}` os campos `{priceMicros, currency, asOf, source}`. | • Uma falha numa fonte não aborta os outros tickers.<br>• O bot não consegue ler nem escrever qualquer outro caminho de `finance/` (testes de regras). |
| **RF-HUB-28** | Uma cotação com `asOf` mais antigo que 3 dias úteis aparece como **"desatualizada"** na interface. | • O cálculo da mais-valia mostra a data da cotação usada. |

## E7 — Notificações

### US-HUB-11 — Receber alertas no telemóvel sem abrir a app · `M` · R4/R5

**Como** dono, **quero** ser avisado de prazos (IUC, seguros, cartões, PPR, CA, WO paradas) **para** não falhar pagamentos nem esquecer clientes.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-29** | No **Android**, notificações **locais** agendadas pelo Flutter (texto descritivo, geradas no dispositivo), reagendadas ao arrancar a app e a cada alteração relevante. | • Funcionam sem rede.<br>• Respeitam a permissão `POST_NOTIFICATIONS` (Android 13+). |
| **RF-HUB-30** | As apps mantêm `notifications/main/schedule/{id}` com `{module, kind, dueAt, offsetsDays, active}`, **sem texto, nomes nem valores**. Chega com o Web Push; até lá, as apps só têm notificações locais. | • Os testes de regras provam que o bot só lê este caminho e as subscrições push. |
| **RF-HUB-31** | Na **PWA**, a subscrição Web Push é pedida após um gesto do utilizador (no iOS, só com a PWA instalada). Fica guardada em `notifications/main/pushSubscriptions/{id}`. | • O ecrã de definições indica se o dispositivo atual está subscrito. |
| **RF-HUB-32** | O workflow **`daily-push`** (08:00 de Lisboa) conta, como bot, os itens com `dueAt − offset = hoje` e envia uma mensagem **genérica** ("Tens N alertas pendentes no castro's hub"). Atualiza `lastNotifiedAt` e marca as subscrições expiradas (HTTP 404 ou 410) com `invalidAt`. | • O texto enviado nunca contém nomes de contas, veículos, clientes ou valores.<br>• Cada alerta é notificado no máximo uma vez por offset. |

## E8 — Backups e reposição

### US-HUB-12 — Ter backups automáticos no meu Drive · `M` · R1/R5

**Como** dono, **quero** backups automáticos e restauráveis **para** não perder anos de registos se algo correr mal, apesar de o plano gratuito não incluir exportações geridas.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-33** | O Hub exporta todas as coleções do dono para JSON, lidas do servidor, preservando os tipos (`Timestamp`, referências), e comprime com gzip num Web Worker. Grava em `Backups/{yyyy-MM-dd}-{HHmm}.json.gz[.enc]`. **R5:** automático ao abrir o Hub, se `system/settings.lastBackupAt` tiver mais de 7 dias, e, se a cifra estiver ativa, cifrado com **AES-GCM** (chave derivada com PBKDF2-SHA-256, 600 000 iterações, salt aleatório). | • O ficheiro tem um cabeçalho com `schemaVersion`, `createdAt`, `project` e `counts` (documentos por coleção).<br>• O backup não bloqueia a interface.<br>• Se saldos ou totais mudarem durante a leitura, recomeça. À terceira vez falha, sem guardar nada. |
| **RF-HUB-34** | Definições → Cópia de segurança, com **"Guardar no Drive"** e **"Descarregar"** (o mesmo ficheiro, para o computador). Precisa de rede. | • Mostra o progresso e o resultado (tamanho e número de documentos).<br>• "Descarregar" avisa que o ficheiro não vai cifrado.<br>• O ficheiro no Drive é comparado com o enviado (SHA-256).<br>• Acima de 5 MB, propõe descarregar. |
| **RF-HUB-35** | (R5) **Retenção** de 8 semanais mais 12 mensais (o primeiro backup de cada mês). Os excedentes criados pelo Hub são apagados. | • Nunca apaga ficheiros que não tenha criado (`drive.file` garante isso). |
| **RF-HUB-36** | **Reposição** em duas partes. (1) **"Verificar uma cópia"** no Hub, do Drive ou do computador: decifra (R5), descomprime, valida o `schemaVersion` e compara as contagens com o cabeçalho, sem escrever nada (*dry-run*). (2) **Script local** `scripts/admin/restore-backup.ts` (Admin SDK, no PC do dono) que importa para um projeto **vazio**, preservando IDs e `Timestamp`s, e no fim conta o que ficou no destino. Tem de ser um script porque as regras impedem, de propósito, recriar histórico imutável (auditoria, eventos da ponte já confirmados, versões do catálogo). | • A verificação no Hub nunca escreve no Firestore.<br>• O script recusa importar para um projeto com dados e exige `--project` explícito. Em produção, pede para escrever o nome do projeto.<br>• O teste trimestral está descrito no [runbook](../06-operations/runbooks.md#rb-05--quarterly-restore-drill). |
| **RF-HUB-37** | A frase-passe da cifra **nunca é guardada**. O ecrã de ativação mostra o aviso de que **não existe recuperação**. | • Ativar a cifra exige escrever a frase-passe duas vezes e confirmar o aviso. |

## E9 — Auditoria

### US-HUB-13 — Saber o que foi apagado ou anulado, e quando · `S` · R1

**Como** dono, **quero** um registo das ações destrutivas **para** perceber e corrigir um erro acidental.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-38** | Registo *append-only* em `audit/main/entries/{id}` para: eliminações, estornos da ponte, anonimização RGPD, publicação do catálogo, reposição de backups, regras de categoria aplicadas aos movimentos antigos (`recategorize`, uma por aplicação) e alterações de definições de segurança. Campos: `at`, `app`, `action`, `targetPath`, `summary`. **Sem valores financeiros nem dados pessoais.** | • As regras proíbem `update` e `delete` de entradas.<br>• Cada ação listada gera exatamente uma entrada. |
| **RF-HUB-39** | Vista de auditoria no Hub, com filtros por app, ação e intervalo de datas. | • Lista paginada (25 por página), da mais recente para a mais antiga. |

## E10 — Dashboards diários ("Hoje")

### US-HUB-14 — Ver o essencial do dia em todas as apps · `M` · R1

**Como** dono, **quero** que cada app abra num ecrã "Hoje" com o que precisa da minha atenção e os números mais úteis do mês **para** saber em segundos o que tenho de fazer, sem abrir listas e relatórios. Ver [08-daily-dashboards.md](../08-daily-dashboards.md).

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-41** | **Hub "Hoje"** (página inicial): "Atenção hoje" com os pendentes de todos os módulos ordenados por urgência (Finance, Tech, Test, Site e sistema), resumo do mês por módulo e estado do sistema (último backup, workflows, quotas). | • Cada item abre a lista filtrada correspondente.<br>• Sem pendentes, o cartão diz "Nada pendente". |
| **RF-HUB-42** | **Regras comuns dos ecrãs "Hoje"** (Hub, Finance, Tech, módulo Test): primeiro "Atenção", depois o mês; só agregados e consultas indexadas (**≤ 30 leituras** por abertura normal; a primeira num aparelho, depois de terminar sessão ou de apagar algo pode ler tudo uma vez); funciona offline a partir da cache com a hora da última atualização; os números vêm das mesmas regras dos vetores partilhados. | • Abertura em < 1 s a partir da cache.<br>• Teste de integração conta as leituras por abertura. |
| **RF-HUB-43** | **Personalização**: esconder e reordenar cartões por app (`system/settings.dashboards`); o cartão "Atenção" não pode ser escondido. No Hub, em "Personalizar", com botões de subir e descer. | • A ordem escolhida no Hub para a Tech aplica-se também na app Tech. |

## E11 — Módulo Site

O site público (`castrosfix.pt`) vive no repositório [`castros-site`](https://github.com/castros-labs/castros-site/tree/main/docs), que especifica as páginas. Aqui está o que o dono faz no Hub. Todos os dados deste módulo estão no projeto público ([ADR-0015](../adr/0015-public-site-separate-project.md), [schema](../03-data/firestore-schema.md#public-project)).

### US-HUB-15 — Gerir e publicar o site sem mexer em código · `M` · S1

**Como** dono, **quero** mudar os textos, os preços e a zona no Hub e publicar com um botão **para** ter o site sempre certo sem abrir o repositório.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-44** | **Módulo Site** com ligação própria ao projeto público (segunda app Firebase, `public`), usando o login Google já feito. Se esse projeto não responder ou a sessão lá falhar, o módulo mostra "Ligar ao site" e o resto do Hub funciona normalmente. | • Com sessão no Hub, o módulo abre sem segundo login.<br>• Terminar sessão no Hub termina também a do projeto público e apaga a cache dos dois.<br>• O código do módulo Site não importa os módulos Finance nem Tech. |
| **RF-HUB-45** | **Conteúdos**: título, introdução, frase dos orçamentos, passos do "Como funciona" e páginas visíveis (pedir orçamento, acompanhar, avaliações, trabalhos). Grava em `site/draft`. | • Os limites de tamanho são os do contrato `site-content` e aparecem no campo.<br>• O rascunho nunca altera o site antes de publicar. |
| **RF-HUB-46** | **Categorias e preços**: lista por tipo de equipamento, com nome, descrição e reparações (nome, preço "a partir de" e nota), ordenável. Sem preço, o site mostra "Sob orçamento". | • Preços em cêntimos inteiros.<br>• Só preços finais ao cliente: o ecrã não mostra nem pede custos ou margens. |
| **RF-HUB-47** | **Zona e deslocação**: texto da zona, nota sobre a entrega e a recolha, taxas por distância (podem ser 0 €) e interruptor "Faço deslocações". | • O ecrã avisa que a morada nunca deve ser escrita.<br>• Com o interruptor desligado, o site não menciona recolhas nem taxas. |
| **RF-HUB-50** | **"Publicar site"**: mostra as diferenças para a versão online, valida pelo contrato, cria a versão *n* imutável com checksum e indica quando fica visível (≤ 1 h), com atalho para o workflow. Ver [fluxo](../04-flows/seq-site-publish.md). | • Um rascunho inválido não publica e indica o campo errado.<br>• Duas publicações em simultâneo não criam a mesma versão.<br>• O Hub mostra a versão publicada e a que está online (`version.json`). |
| **RF-HUB-54** | **Backup do projeto público**: segundo ficheiro em cada backup (RF-HUB-33), sem os pedidos de orçamento nem o acompanhamento. Ver [backups](../06-operations/backups.md). | • O ficheiro não contém nomes nem contactos de pedidos.<br>• "Verificar backup" valida os dois ficheiros. |

### US-HUB-16 — Mostrar trabalhos e avaliações com honestidade · `S` · S2

**Como** dono, **quero** escolher as fotos e moderar as avaliações **para** mostrar trabalho verdadeiro sem expor clientes.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-48** | **Galeria "Trabalhos"**: pares antes/depois escolhidos das fotos de uma WO, com título, tipo de equipamento e mês. O Hub converte cada foto em WebP até 200 KB, sem EXIF, e obriga a confirmar que o cliente autorizou e que não se veem dados pessoais, números de série nem ecrãs com conteúdo. | • Uma foto com EXIF de GPS fica sem ele.<br>• Sem as duas confirmações, não se pode guardar.<br>• A foto só fica pública depois de publicar. |
| **RF-HUB-49** | **Moderação de avaliações**: aprovar ou remover com um motivo (spam, insulto, dados pessoais, pedido do cliente). O texto do cliente nunca é editado e **não existe motivo "negativa"**. As aprovadas entram na publicação seguinte. | • Remover exige um motivo.<br>• O ecrã mostra a média de todas as aprovadas, que é a mesma do site.<br>• Remover uma avaliação já publicada propõe publicar e apaga as versões antigas. |

### US-HUB-17 — Responder a quem chega pelo site · `S` · S2

**Como** dono, **quero** ver os pedidos e as visitas no Hub **para** não perder um cliente e perceber de onde vem.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-51** | **Pedidos de orçamento**: lista no módulo e no "Hoje", com resposta por WhatsApp, telefone ou e-mail, estado (recebido, contactado) e conversão em cliente + WO pelas regras da [Tech](https://github.com/castros-labs/castros-tech/blob/main/docs/04-domain/public-site.md). | • Converter duas vezes o mesmo pedido cria uma só WO.<br>• O texto do visitante aparece sempre como texto simples. |
| **RF-HUB-52** | **Estatísticas**: visitas por dia, página de entrada e origem, a partir de `siteStats`. Sem dados sobre pessoas. | • O gráfico de 30 dias faz ≤ 30 leituras.<br>• Um dia que chegou às 2000 visitas aparece como "2000 ou mais". |
| **RF-HUB-53** | **Interruptor "Formulários abertos"** (`site/settings.formsOpen`), com efeito imediato, e limpeza ao abrir o módulo: pedidos com mais de 90 dias e contadores de pedidos com mais de 7 dias. | • Desligado, as regras recusam pedidos e avaliações.<br>• Fica desligado em produção até ao Grande teste final. |

### US-HUB-18 — Ler e responder às mensagens do site · `M` · S0

**Como** dono, **quero** ler no Hub o que me escrevem na página Contactos **para** responder sem depender do WhatsApp do visitante.

| RF | Descrição | Critérios de aceitação |
|---|---|---|
| **RF-HUB-55** | **Mensagens do site** ([ADR-0016](../adr/0016-contact-messages-before-final-test.md)): lista da mais recente para a mais antiga, com resposta por e-mail, WhatsApp ou telefone, estado (por responder, respondida) e apagar com confirmação. Interruptor **"Receber mensagens do site"** (`site/settings.messagesOpen`), com efeito imediato. O "Hoje" mostra quantas estão por responder, sem o nome nem o texto. Ao abrir, apaga as mensagens com mais de 90 dias e os contadores com mais de 7. | • Desligado, ou sem definições, as regras recusam mensagens. Os pedidos de orçamento têm interruptor próprio e não mudam.<br>• O texto do visitante aparece sempre como texto simples, e uma mensagem com dados inválidos só pode ser apagada.<br>• Nenhuma mensagem fica guardada no browser nem entra nos backups.<br>• Não há aviso automático: o site indica o WhatsApp para casos urgentes. |
