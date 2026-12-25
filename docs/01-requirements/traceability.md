# Matriz de rastreabilidade — requisitos transversais

> Tipos de teste: **U** unitário · **R** regras Firestore (emulador) · **I** integração (emulador) · **E** smoke E2E Playwright · **M** manual (checklist de release) · **S** snapshot visual.

| US | RF | Caso de teste | Tipo | Descrição resumida |
|---|---|---|---|---|
| US-HUB-01 | RF-HUB-01 | TC-HUB-01 | R | Uma conta Google sem a claim `owner` é negada em todos os caminhos |
| US-HUB-01 | RF-HUB-01 | TC-HUB-02 | E | Login Google (emulador de Auth) leva ao shell do Hub; sem claim, aparece "Sem acesso" |
| US-HUB-01 | RF-HUB-02 | TC-HUB-03 | M | `set-owner-claim` é idempotente e escreve em `audit/` |
| US-HUB-02 | RF-HUB-03 | TC-HUB-04 | E | Ao fim de 30 min simulados aparece o ecrã de bloqueio e a cache mantém-se |
| US-HUB-02 | RF-HUB-04 | TC-HUB-05 | I | "Terminar sessão" deixa o IndexedDB sem documentos |
| US-HUB-03 | RF-HUB-05 | TC-HUB-06 | M | Depois de `revoke-sessions`, o dispositivo antigo perde o acesso em ≤ 1 h |
| US-HUB-04 | RF-HUB-06 | TC-HUB-07 | E | Trocar de módulo preserva a rota e não recarrega a app |
| US-HUB-04 | RF-HUB-07 | TC-HUB-08 | S | Snapshots dos temas claro e escuro passam a verificação de contraste AA |
| US-HUB-04 | RF-HUB-08 | TC-HUB-09 | U | `formatEuro(-123456) == "-1 234,56 €"`; datas `dd/MM/yyyy` |
| US-HUB-05 | RF-HUB-09 | TC-HUB-10 | M | Lighthouse "installable"; abre offline com dados em cache |
| US-HUB-05 | RF-HUB-10 | TC-HUB-11 | I | O indicador mostra o número de escritas pendentes offline |
| US-HUB-06 | RF-HUB-11 | TC-HUB-12 | M | O pedido OAuth tem apenas o scope `drive.file` |
| US-HUB-06 | RF-HUB-12 | TC-HUB-13 | I | A pasta é recriada se o ID guardado já não existir (mock da Drive API) |
| US-HUB-06 | RF-HUB-13 | TC-HUB-14 | U | `DriveFileRef` válido contra `common.schema.json` |
| US-HUB-06 | RF-HUB-14 | TC-HUB-15 | U | O mesmo `sha256` na mesma pasta não origina um segundo upload |
| US-HUB-06 | RF-HUB-15 | TC-HUB-16 | U | Imagem de 4000×3000 vira 1600×1200, sem EXIF de GPS |
| US-HUB-07 | RF-HUB-16 | TC-HUB-17 | U | A máquina de estados da fila respeita o backoff e o máximo de 5 tentativas |
| US-HUB-07 | RF-HUB-17 | TC-HUB-18 | E | "Enviar pendentes (n)" esvazia a fila (Drive simulado) |
| US-HUB-07 | RF-HUB-18 | TC-HUB-19 | U | Um item com WO `WO-TMP-*` fica *bloqueado* até haver número definitivo |
| US-HUB-07 | RF-HUB-40 | TC-HUB-43 | I | Um vídeo de 150 MB retoma o upload depois de um corte de rede; com dados móveis fica à espera de Wi-Fi |
| US-HUB-08 | RF-HUB-19 | TC-HUB-20 | U | IDs determinísticos: duas criações do mesmo evento dão o mesmo ID |
| US-HUB-08 | RF-HUB-20 | TC-HUB-21 | I | Confirmar cria a transação e atualiza o evento, o resumo e o saldo num único batch |
| US-HUB-08 | RF-HUB-21 | TC-HUB-22 | I | Anular um pagamento confirmado gera `-rev-1`; o original não é apagado |
| US-HUB-08 | RF-HUB-21 | TC-HUB-23 | R | `delete` em `bridge/**` é negado |
| US-HUB-08 | RF-HUB-22 | TC-HUB-24 | U | Uma transação da ponte soma em `neutralCents` e não em rendimentos ou gastos |
| US-HUB-09 | RF-HUB-23 | TC-HUB-25 | R | `update` e `delete` em `testCatalog/published/versions/*` são negados |
| US-HUB-09 | RF-HUB-23 | TC-HUB-26 | U | O snapshot gerado é válido contra `test-catalog.schema.json` e tem o checksum correto |
| US-HUB-09 | RF-HUB-24 | TC-HUB-27 | I | O exportador não faz deploy quando o hash não muda |
| US-HUB-09 | RF-HUB-25 | TC-HUB-28 | E | "Publicar agora" abre o URL do workflow |
| US-HUB-10 | RF-HUB-26 | TC-HUB-29 | U | Vender a posição toda remove o ticker de `activeTickers` |
| US-HUB-10 | RF-HUB-27 | TC-HUB-30 | R | O bot escreve `quotes/*` com campos válidos e é negado no resto de `finance/` |
| US-HUB-10 | RF-HUB-27 | TC-HUB-31 | U | O fallback é usado quando a Yahoo devolve 429; uma falha num ticker não afeta os outros |
| US-HUB-10 | RF-HUB-28 | TC-HUB-32 | U | `asOf` há mais de 3 dias úteis marca a cotação como desatualizada (fins de semana excluídos) |
| US-HUB-11 | RF-HUB-29 | TC-HUB-33 | M | Uma notificação local dispara em modo de avião |
| US-HUB-11 | RF-HUB-30 | TC-HUB-34 | R | O bot lê `schedule` e só pode atualizar `lastNotifiedAt` |
| US-HUB-11 | RF-HUB-31 | TC-HUB-35 | M | Subscrição Web Push numa PWA instalada em iOS 16.4+ |
| US-HUB-11 | RF-HUB-32 | TC-HUB-36 | U | A mensagem gerada não contém dados do documento (apenas contagens) |
| US-HUB-12 | RF-HUB-33 | TC-HUB-37 | U | Ida e volta export → gzip → AES-GCM → import preserva os tipos e as contagens |
| US-HUB-12 | RF-HUB-33, 34 | TC-HUB-60 | I | Uma mudança de saldos durante a leitura recomeça a cópia; à terceira vez falha e não guarda nada |
| US-HUB-12 | RF-HUB-35 | TC-HUB-38 | U | A retenção mantém 8 semanais e 12 mensais com datas sintéticas |
| US-HUB-12 | RF-HUB-36 | TC-HUB-39 | I | A verificação no Hub não escreve nada; o script de reposição recusa um projeto com dados |
| US-HUB-12 | RF-HUB-37 | TC-HUB-40 | M | Ativar a cifra exige a dupla introdução e a confirmação do aviso |
| US-HUB-13 | RF-HUB-38 | TC-HUB-41 | R | `update` e `delete` em `audit/**` são negados; `create` só pelo owner |
| US-HUB-13 | RF-HUB-39 | TC-HUB-42 | E | Os filtros da vista de auditoria funcionam |
| US-HUB-14 | RF-HUB-41 | TC-HUB-44 | E | O "Hoje" do Hub junta os pendentes dos módulos e cada item abre a lista filtrada |
| US-HUB-14 | RF-HUB-42 | TC-HUB-45 | I | Cada "Hoje" abre da cache em < 1 s e faz ≤ 30 leituras |
| US-HUB-14 | RF-HUB-43 | TC-HUB-46 | E | Esconder e reordenar cartões fica guardado; "Atenção" não se esconde |
| US-HUB-15 | RF-HUB-44 | TC-HUB-47 | I | Com o emulador do projeto público parado, o módulo mostra "Ligar ao site" e o resto do Hub funciona |
| US-HUB-15 | RF-HUB-45 | TC-HUB-48 | U | Um rascunho acima dos limites do contrato é recusado e indica o campo |
| US-HUB-15 | RF-HUB-46 | TC-HUB-49 | U | Uma reparação sem preço sai como "Sob orçamento"; nenhum campo de custo chega ao contrato |
| US-HUB-15 | RF-HUB-47 | TC-HUB-50 | E | Desligar "Faço deslocações" retira recolhas e taxas da versão publicada |
| US-HUB-16 | RF-HUB-48 | TC-HUB-51 | U | A conversão da foto respeita 200 KB e remove o EXIF; sem confirmações não guarda |
| US-HUB-16 | RF-HUB-49 | TC-HUB-52 | R | A moderação só altera o estado e o motivo; mudar o texto ou remover sem motivo é negado |
| US-HUB-15 | RF-HUB-50 | TC-HUB-53 | R | A versão *n* só é criada na transação que avança `latestVersion`; não se altera depois |
| US-HUB-17 | RF-HUB-51 | TC-HUB-54 | I | Repetir uma conversão interrompida cria uma só WO e apaga o pedido |
| US-HUB-17 | RF-HUB-52 | TC-HUB-55 | I | O gráfico de 30 dias faz ≤ 30 leituras |
| US-HUB-17 | RF-HUB-53 | TC-HUB-56 | R | Com `formsOpen` desligado ou ausente, pedidos e avaliações são negados |
| US-HUB-15 | RF-HUB-54 | TC-HUB-57 | U | O backup do projeto público não inclui `leads`, `messages` nem `publicTracking` |
| US-HUB-18 | RF-HUB-55 | TC-HUB-58 | R+I | Com `messagesOpen` desligado ou ausente, e a partir da 51.ª do dia, as mensagens são negadas; ao abrir a página, uma com 91 dias é apagada e uma com 89 fica |

## Cobertura por RNF (verificação automática)

| RNF | Verificação | Job de CI |
|---|---|---|
| RNF-05 | Lighthouse CI + limite de tamanho do bundle | `hub-ci / perf` |
| RNF-12 | TC-HUB-01, 23, 25, 30, 34, 41, 52, 53, 56, 58 e testes de regras completos | `rules-test` |
| RNF-13 | Secret scanning, CodeQL, Dependabot | Funcionalidades nativas do GitHub |
| RNF-16 | Testes do codec do QR e fuzzing | `castros-test / test`, `castros-tech / test` |
| RNF-20 | axe nos smoke tests | `hub-ci / e2e` |
| RNF-23 | Limite de cobertura | `*/test` |
| RNF-24 | Regras de fronteiras | `*/lint` |
| RNF-25 | Geração de tipos a partir dos contratos + `git diff --exit-code` | `contracts` |
