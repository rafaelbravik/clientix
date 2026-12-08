-- 9071 · Instagram Business Login por OAuth da instalação, com contas por tenant.
-- O App ID e o endpoint compartilhado pertencem ao dono da instalação. Cada
-- organização autoriza a própria conta profissional e mantém o próprio token.

alter table public.platform_meta_app
  add column if not exists instagram_app_id text,
  add column if not exists instagram_app_secret_encrypted bytea,
  add column if not exists instagram_webhook_path_token text;

comment on column public.platform_meta_app.instagram_app_id is
  'App ID usado no Business Login do Instagram. Escopo da instalação; não é segredo e não pertence a um tenant.';
comment on column public.platform_meta_app.instagram_app_secret_encrypted is
  'Instagram App Secret do Business Login, cifrado em repouso e compartilhado pela instalação; separado da credencial da API Oficial da Meta. Usado na troca OAuth e na assinatura dos webhooks do Instagram.';
comment on column public.platform_meta_app.instagram_webhook_path_token is
  'Token aleatório de 256 bits do webhook compartilhado do Instagram. Usado no caminho do endpoint e como verify token no handshake; a entrega POST ainda exige assinatura HMAC do Instagram App Secret.';

alter table public.channel_sessions
  add column if not exists instagram_token_expires_at timestamptz,
  add column if not exists instagram_webhook_subscribed boolean not null default false;

comment on column public.channel_sessions.instagram_token_expires_at is
  'Expiração absoluta do token de longa duração obtido pelo Instagram Business Login.';
comment on column public.channel_sessions.instagram_webhook_subscribed is
  'Indica se a conta profissional foi inscrita nos webhooks do app da instalação.';

create table if not exists public.instagram_oauth_nonces (
  nonce text primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  expira_em timestamptz not null,
  usado_em timestamptz not null default now()
);

comment on table public.instagram_oauth_nonces is
  'Nonces de uso único para o state assinado do OAuth do Instagram. A chave primária impede replay.';

create index if not exists instagram_oauth_nonces_expiracao_idx
  on public.instagram_oauth_nonces (expira_em);

alter table public.instagram_oauth_nonces enable row level security;
revoke all on public.instagram_oauth_nonces from public, anon, authenticated;
grant insert, delete on public.instagram_oauth_nonces to service_role;

notify pgrst, 'reload schema';
