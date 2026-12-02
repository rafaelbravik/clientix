# Spec 21 — WebChat incorporável

## Objetivo

Permitir que uma organização publique um chat em seu próprio site e receba visitantes
anônimos no Inbox. O fluxo não depende de WAHA, Meta ou outro transporte externo.

## Propriedade e identidade

- Uma linha de `channel_sessions` com `provider = webchat` é a configuração tenant-aware.
- `webchat_public_id` é UUID público e único globalmente. Identifica uma configuração, não
  autentica nem concede acesso administrativo.
- O backend resolve a organização pela própria linha encontrada por `webchat_public_id`;
  nenhum `organization_id` do navegador participa da consulta ou da escrita.
- Uma organização tem no máximo uma sessão WebChat não arquivada. `WORKING` habilita o
  widget; `STOPPED` desabilita e revoga imediatamente a leitura e a escrita das sessões
  emitidas. A configuração administrativa usa o guard de `admin`, `requireSupportWrite`,
  quota de canais e `audit()`.
- O visitante não fornece nem escolhe `contact_id`, `conversation_id`, `channel_session_id`
  ou `organization_id`. O servidor cria o contato anônimo e a conversa sob a organização
  resolvida pela sessão.

## Contrato HTTP

| Rota | Autorização e efeito |
|---|---|
| `GET /api/v1/channels/webchat` | Admin autenticado; retorna estado e identificador público. |
| `POST /api/v1/channels/webchat` | Admin autenticado + suporte gravável; recebe `{ enabled?: boolean, auto_invite_on_first_contact?: boolean }`, aplica quota e audita a configuração. |
| `GET /chat/widget.js` | Loader público JavaScript. Lê apenas `data-widget-id`, cria botão e iframe do Clientix. |
| `POST /api/v1/widget/bootstrap` | Público; recebe `widget_public_id` e, opcionalmente, token existente. Resolve sessão ativa, aplica rate limit e cria ou recupera uma conversa limitada. |
| `GET /api/v1/widget/chat` | Token assinado; lê uma conversa e suas últimas mensagens. |
| `POST /api/v1/widget/chat/messages` | Token assinado; grava texto somente na conversa vinculada e aciona `fn_service_inbound`. |
| `GET /api/v1/contacts/{id}/conversations` | Membro autorizado; lista até 50 conversas individuais visíveis pela RLS, mais recentes primeiro. |

O corpo do bootstrap é estrito: campos adicionais como `organization_id` são recusados. Ele aceita `existing_token` ou `handoff_key`, nunca os dois.
O token curto assinado vincula `conversationId`, `organizationId` e `widgetPublicId`, e
expira em 24 horas. O bootstrap só reutiliza token válido para o mesmo widget e a mesma
conversa. Tokens antigos de convite permanecem com compatibilidade de 30 dias; eles não
podem acessar conversas WebChat.

O token novo fica em `sessionStorage` no contexto isolado do iframe e trafega nas chamadas
como Bearer. Não fica na URL, no snippet, no loader nem em cookie compartilhado com o site
do cliente. O token só permite ler e escrever a conversa assinada; todas as queries também
filtram a organização derivada do próprio token, e as rotas verificam o provider, o widget
e o estado habilitado da sessão.

## Identidade e continuidade entre canais

- O convite automático é opt-in por organização e desligado por padrão. Só pode ser ativado
  quando o WebChat está ativo. Ativar grava um carimbo de início: conversas criadas antes desse
  momento ficam inelegíveis, mesmo que recebam novas mensagens depois.
- Para um contato não bloqueado, anonimizado ou mesclado, o convite só é reservado na primeira
  mensagem inbound individual de uma conversa nova e aberta de outro canal. Grupos, histórico
  importado, WebChat e conversas já existentes ficam fora. Um registro único por organização e
  contato impede convites repetidos, inclusive depois da expiração do link.
- O convite ocupa a primeira resposta daquela mensagem e suprime apenas o turno de IA ligado a
  ela. As mensagens seguintes seguem o fluxo normal. O link é enviado pelo canal em que a pessoa
  iniciou o contato; a pessoa precisa abri-lo para continuar no WebChat. O envio inicial continua
  sujeito às regras e tarifas do canal de origem.
- A chave é derivada por HMAC da chave de servidor e do par organização/mensagem, guarda somente
  SHA-256 no banco e fica no fragmento do link (`#handoff=...`). A validade é de 24 horas e o
  resgate é de uso único. Reentrega do mesmo evento reutiliza a mesma reserva e a mesma mensagem
  de saída; uma tentativa nova para o mesmo contato não emite outro link.
- A chave fica no fragmento do link (`#handoff=...`), não na query string. O iframe a remove
  da barra de endereço antes do bootstrap; o servidor não registra o valor em logs nem na
  trilha de auditoria. Como o cliente precisa receber o link, a chave aparece no corpo da
  mensagem de saída e no histórico desse canal enquanto a mensagem for retida. Uma chave
  pode ser resgatada uma vez, apenas para o widget e a sessão que a emitiram; quem receber
  uma cópia antes do uso também poderá resgatá-la.
- O contato e a conversa de origem vêm do registro do servidor, não do navegador. No resgate,
  uma transação reutiliza a conversa individual existente da mesma organização, contato e
  sessão WebChat; se ainda não existir, cria uma. Essa unicidade já é garantida pelo banco.
  Uma conversa WebChat encerrada só volta a ficar ativa quando o cliente envia uma nova
  mensagem. A conversa original não muda e cada canal mantém suas mensagens e transporte próprios.
- O link não procura pessoa por nome, telefone ou e-mail e não une registros parecidos. Ele
  prova a continuidade porque foi emitido de uma conversa específica. Uma visita anônima sem
  convite continua recebendo sua identidade anônima habitual. Convite inválido ou expirado
  falha sem abrir uma nova identidade anônima.
- A ficha do contato lista até 50 conversas individuais que o usuário pode ver pela RLS. Ela
  não combina mensagens em um transcript único nem mostra histórico de contatos anonimizados.

## Entrada, Inbox e resposta

1. A tela de Conexões cria uma sessão WebChat e mostra o snippet com o identificador público.
2. O loader adiciona um iframe em `/chat/embed/{widget_public_id}`; o site externo não recebe
   token nem credencial do Clientix.
3. O iframe chama o bootstrap na mesma origem do aplicativo. O servidor cria um contato
   `Visitante` e uma conversa `channel = webchat`, com `provider_conversation_id` igual ao
   id local da conversa.
4. A primeira mensagem entra em `messages` e chama `fn_service_inbound`; a conversa aparece
   no Inbox existente.
5. A resposta humana ou do agente usa o handler central de mensagens. O adapter local
   registra a confirmação sem chamar serviço externo; o visitante recebe a linha persistida
   pelo polling autenticado da própria conversa.

## Abuso e origem

- Bootstrap: limite por IP e por widget; consulta de conversa: por token e IP; envio de
  mensagens: limite por sessão/conversa e IP na infraestrutura existente.
- O produto **não possui política de allowed origins** para WebChat. Qualquer site pode
  incorporar o loader público. `Origin` e `Referer` não são usados como autenticação; o
  identificador público, o token de conversa e os rate limits formam o contrato atual.
- Não há CORS aberto no bootstrap: o código roda dentro do iframe na origem Clientix.
- A exceção de framing é restrita ao path do iframe público; o restante da aplicação mantém
  `X-Frame-Options: DENY`.

## Limites atuais

- WebChat envia texto local para conversas que existem; não entrega campanhas a visitantes
  offline, não envia mídia/áudio/templates e não oferece edição de mensagens.
- Um bootstrap novo sem token existente cria uma nova identidade anônima e conversa. O token
  em `sessionStorage` permite retomar a mesma conversa na sessão do navegador enquanto válido.
- Um bootstrap com convite abre a conversa WebChat vinculada ao contato conhecido. Mensagens
  anteriores de outros canais continuam em suas conversas originais e aparecem na ficha como
  atendimentos separados.
- O opt-in é guardado na metadata da sessão WebChat. A tabela `webchat_auto_invites` mantém só
  identificadores necessários à deduplicação e é acessível por RPC server-only, com RLS ligada e
  sem grants diretos a papéis PostgREST.
- O fluxo usa rate limit em memória quando Upstash Redis não está configurado, conforme o
  fallback existente da instalação; isso reduz a proteção em múltiplos nós.
- Não declarar E2E certificado em provedor externo por causa desta implementação local.
