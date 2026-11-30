# Runbook — Vendor e licenciamento em VPS separada

Este desenho instala o Vendor na VPS-1 e o Customer Cloud na VPS-2. O projeto
Supabase usado pelo Vendor é dedicado à instalação do Dono: ele atende a
autenticação do painel e guarda o banco central de licenças no schema privado
`control_plane`. **Não aponte o Vendor para o projeto Supabase do Customer Cloud.**

O Compose Vendor executa o app, HTTPS, Redis/SRH e o agendador privado. WAHA,
worker e dados de atendimento permanecem no Customer Cloud. O Postgres gerenciado
do projeto Supabase substitui um contêiner Postgres adicional na VPS-1.

## Pré-requisitos

- Uma VPS com Docker Compose, DNS do domínio apontado para ela e portas TCP 80/443
  abertas. Restrinja SSH às origens administrativas.
- Uma release publicada e acesso privado de leitura GHCR para
  `clientix-vendor`, `clientix-vendor-migrator` e `clientix-ingress` conforme
  [`ghcr-privado.md`](ghcr-privado.md).
- Um projeto Supabase exclusivo do Vendor, com URL HTTPS, chaves de Auth e senha
  do Postgres. Mantenha-o em região próxima à VPS sempre que possível.
- A chave de assinatura privada já registrada para a trust root
  `clientix-license-2026-01`, entregue como arquivo Docker secret. **Não gere uma
  nova chave neste procedimento.** Se a chave original não estiver disponível,
  pare: trocar a raiz exige coordenar uma release Customer que confie na nova
  chave.

Para começar com poucos usuários administrativos, uma VPS de 2 vCPU / 4 GB pode
rodar o Vendor sem um Postgres local. Dimensione novamente se a concorrência do
painel, os trabalhos de manutenção ou a memória observada exigirem mais recursos.

## 1. Prepare o Supabase exclusivo do Vendor

Este roteiro prepara uma instalação nova. Se o Control Plane já contém licenças
emitidas em outro PostgreSQL, faça um plano próprio de backup e restauração
dessas tabelas antes da mudança; instalar o baseline num projeto vazio não migra
os registros comerciais existentes.

Use a conexão direta do projeto para um backend persistente quando a VPS tiver
IPv6 ou conectividade IPv4 habilitada. Se a VPS for somente IPv4, use o
**Session pooler** do Supabase. O runtime usa advisory locks de sessão para
impedir duas execuções simultâneas do billing; não configure o **Transaction
pooler** para `CONTROL_PLANE_DATABASE_URL`. Veja
[os modos de conexão do Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres).

Antes de aplicar o baseline, crie duas roles de runtime no Postgres do projeto,
com senhas aleatórias distintas. Não reutilize a senha de `postgres` nem use a
role administrativa nos contêineres:

- `agent_worker`: `LOGIN`, `NOINHERIT` e `BYPASSRLS`; sem `SUPERUSER`,
  `CREATEDB`, `CREATEROLE`, `REPLICATION` ou memberships. O baseline exige essa
  role para conceder à aplicação somente a allowlist de acesso ao schema
  `public`.
- `clientix_control_plane`: `LOGIN`, `NOINHERIT` e sem `BYPASSRLS`, privilégios
  administrativos ou memberships. As migrações concedem a ela somente o acesso
  de leitura/escrita necessário no schema `control_plane`.

Configure `SUPABASE_DB_URL` com a primeira role e
`CONTROL_PLANE_DATABASE_URL` com a segunda. A documentação do Supabase recomenda
uma role por serviço e credenciais distintas.

O schema `control_plane` não deve constar em **Data API → Exposed schemas**.
As migrações também revogam acesso das roles `anon` e `authenticated`; a licença
é acessada somente pelo backend Vendor via conexão PostgreSQL TLS, não pelo
cliente web nem pelo REST API.

## 2. Separe configuração de runtime e migração

No diretório de implantação, copie `vendor.env.example` para `.env.vendor` e
`vendor.env.admin.example` para `.env.vendor.admin`. Preencha os valores fora do
Git e mantenha o segundo arquivo restrito ao administrador:

```bash
chmod 600 .env.vendor .env.vendor.admin
```

Em `.env.vendor`, use:

- `SUPABASE_DB_URL`: role de runtime da aplicação no projeto Supabase do Vendor.
- `CONTROL_PLANE_DATABASE_URL`: a role `clientix_control_plane` no mesmo projeto
  e endpoint. Senhas geradas em hexadecimal evitam problemas de percent-encoding.
- `CONTROL_PLANE_PEPPER`, chaves do Supabase Auth e demais segredos indicados no
  template. Cada segredo deve ser aleatório e exclusivo.
- `CONTROL_PLANE_LICENSE_SIGNING_KEYS_FILE` aponta para o arquivo montado como
  Docker secret, não para uma variável no `.env`.

Em `.env.vendor.admin`, configure `SUPABASE_DB_ADMIN_URL` para o mesmo projeto.
Ela será lida somente nos comandos one-shot de migração; o serviço `app` recebe
essa variável vazia, e o scheduler não recebe nenhuma URL administrativa.

Gere as duas senhas de role com `openssl rand -hex 32` e coloque-as nas URLs
correspondentes de `.env.vendor`. Depois crie as roles usando uma sessão psql
administrativa e defina cada senha sem incluí-la no histórico do comando:

```bash
set -a
. ./.env.vendor.admin
set +a
psql "$SUPABASE_DB_ADMIN_URL"
```

No prompt do `psql`, execute:

```sql
CREATE ROLE agent_worker WITH LOGIN NOINHERIT BYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
\password agent_worker
CREATE ROLE clientix_control_plane WITH LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
\password clientix_control_plane
```

Quando `psql` pedir, informe a senha hex correspondente à URL de cada role. Não
adicione uma role à outra. Gere também os demais segredos internos sem os enviar
no chat; para cada valor hexadecimal de 32 bytes:

```bash
openssl rand -hex 32
```

## 3. Aplique os schemas uma vez

Autentique no GHCR com uma conta que tenha `read:packages`. Os pacotes continuam
privados. Copie o arquivo de chave já registrado para o caminho de secret
configurado no Compose e aplique permissões de leitura somente ao usuário do
contêiner Vendor.

Na primeira instalação, aplique o baseline Supabase do Vendor e depois as
migrações do Control Plane. O segundo comando exige aprovação explícita:

```bash
docker compose --env-file .env.vendor --env-file .env.vendor.admin \
  -f docker-compose.vendor.yml --profile tools run --rm vendor-supabase-migrator install

CONTROL_PLANE_MIGRATIONS_APPROVED=yes docker compose \
  --env-file .env.vendor --env-file .env.vendor.admin \
  -f docker-compose.vendor.yml --profile tools run --rm control-plane-migrator
```

O migrator do Control Plane confirma que a conexão administrativa, a conexão de
runtime e o `SUPABASE_DB_URL` apontam para o mesmo banco Vendor-only e verifica
que `clientix_control_plane` não possui privilégios administrativos. O baseline
confirma também o contrato restrito da role `agent_worker`. Se uma URL de banco
Customer for definida em `CLIENTIX_CUSTOMER_DATABASE_URL`, o migrator do Control
Plane recusa migrar para esse mesmo banco.

Para uma atualização do baseline, faça backup do projeto Supabase e rode:

```bash
docker compose --env-file .env.vendor --env-file .env.vendor.admin \
  -f docker-compose.vendor.yml --profile tools run --rm vendor-supabase-migrator update --backup-ack
```

Em seguida, rode novamente o migrator do Control Plane com a aprovação
explícita. Os migrators validam checksums e param se uma migração aplicada tiver
sido alterada.

## 4. Inicie e confira o Vendor

Depois que a release estiver publicada no GHCR:

```bash
docker compose --env-file .env.vendor -f docker-compose.vendor.yml pull
docker compose --env-file .env.vendor -f docker-compose.vendor.yml up -d
docker compose --env-file .env.vendor -f docker-compose.vendor.yml ps
curl --fail https://vendor.seudominio.com.br/api/v1/health
```

O Vendor não precisa de WAHA; a sonda de saúde informa WAHA como não aplicável.
Conclua o `/setup` para criar o proprietário da plataforma. O setup cria o
proprietário global; cadastre empresas depois pelo painel `/admin`.

## 5. Backup e operação

- Faça backup do projeto Supabase do Vendor e confirme que a recuperação foi
  testada. Ele contém usuários do painel, licenças, instalações e auditoria.
- Guarde o arquivo de chave privada de assinatura em backup cifrado e separado
  da VPS. Ele não fica no banco nem no repositório.
- Faça backup dos dados do Customer Cloud na VPS-2 separadamente; não misture
  bancos, chaves ou volumes entre as duas instalações.
- Para deploy, atualize `CLIENTIX_VERSION` para uma release imutável e rode o
  migrator antes de trocar o app. Mantenha o tag anterior disponível para
  rollback e não reverta schema sem um procedimento de recuperação próprio.
