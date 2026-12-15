-- 9071 · Retira os transportes nativos de Instagram e TikTok.
-- Mantém conversas, mensagens, identidade social e os canais conectados via Zernio.

-- Encerra o recebimento/envio direto e remove credenciais próprias do transporte.
UPDATE public.channel_sessions
   SET archived_at = COALESCE(archived_at, clock_timestamp())
 WHERE provider IN ('instagram', 'tiktok')
   AND archived_at IS NULL;

ALTER TABLE public.channel_sessions
  DROP CONSTRAINT IF EXISTS channel_sessions_webhook_secret_provider_check;

ALTER TABLE public.channel_sessions
  ADD CONSTRAINT channel_sessions_webhook_secret_provider_check
  CHECK (
    provider IN ('webchat', 'telegram_user')
    OR (provider IN ('instagram', 'tiktok') AND archived_at IS NOT NULL)
    OR webhook_secret_encrypted IS NOT NULL
  );

COMMENT ON CONSTRAINT channel_sessions_webhook_secret_provider_check ON public.channel_sessions IS
  'Providers com webhook exigem segredo; WebChat e Telegram User não recebem webhooks, e sessões nativas legadas de Instagram/TikTok ficam arquivadas sem credenciais.';

UPDATE public.channel_sessions
   SET instagram_token_encrypted = NULL,
       tiktok_token_encrypted = NULL,
       tiktok_refresh_token_encrypted = NULL,
       webhook_secret_encrypted = NULL,
       webhook_path_token = NULL
 WHERE provider IN ('instagram', 'tiktok');

ALTER TABLE public.channel_sessions
  DROP CONSTRAINT IF EXISTS channel_sessions_native_direct_archived_check;

ALTER TABLE public.channel_sessions
  ADD CONSTRAINT channel_sessions_native_direct_archived_check
  CHECK (provider NOT IN ('instagram', 'tiktok') OR archived_at IS NOT NULL);

-- Estas regras pertencem somente ao transporte nativo. Desativamos sem apagar
-- a configuração histórica da empresa.
UPDATE public.instagram_comment_rules
   SET active = false,
       updated_at = clock_timestamp()
 WHERE active IS TRUE;

-- A matriz de recursos não oferece mais Comment-to-DM. Os canais permitidos
-- continuam com os mesmos IDs, usados pelo fluxo social via Zernio.
ALTER TABLE public.platform_plan_catalog
  DROP CONSTRAINT IF EXISTS platform_plan_catalog_features_shape;

UPDATE public.platform_plan_catalog
   SET features = features - 'comment_to_dm';

ALTER TABLE public.platform_plan_catalog
  ADD CONSTRAINT platform_plan_catalog_features_shape CHECK (
    (features ? 'campaigns' AND jsonb_typeof(features->'campaigns') = 'boolean')
    AND (features ? 'ai_agent' AND jsonb_typeof(features->'ai_agent') = 'boolean')
    AND (features ? 'voice_calls' AND jsonb_typeof(features->'voice_calls') = 'boolean')
  );

UPDATE public.organizations
   SET settings = jsonb_set(
     settings,
     '{plan_limits,features}',
     (settings #> '{plan_limits,features}') - 'comment_to_dm',
     false
   )
 WHERE jsonb_typeof(settings #> '{plan_limits,features}') = 'object'
   AND (settings #> '{plan_limits,features}') ? 'comment_to_dm';

-- O Login de Negócios do Instagram existia em uma linha de desenvolvimento
-- local. Limpa essas colunas condicionalmente, sem exigir que existam em
-- instalações que nunca aplicaram aquela migration.
DO $retire_instagram_business_login$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'channel_sessions'
       AND column_name = 'instagram_token_expires_at'
  ) THEN
    EXECUTE 'UPDATE public.channel_sessions SET instagram_token_expires_at = NULL WHERE provider = ''instagram''';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'channel_sessions'
       AND column_name = 'instagram_webhook_subscribed'
  ) THEN
    EXECUTE 'UPDATE public.channel_sessions SET instagram_webhook_subscribed = false WHERE provider = ''instagram''';
  END IF;

  IF to_regclass('public.platform_meta_app') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'platform_meta_app'
          AND column_name = 'instagram_app_secret_encrypted'
     ) THEN
    EXECUTE 'UPDATE public.platform_meta_app SET instagram_app_secret_encrypted = NULL';
  END IF;

  IF to_regclass('public.platform_meta_app') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'platform_meta_app'
          AND column_name = 'instagram_app_id'
     ) THEN
    EXECUTE 'UPDATE public.platform_meta_app SET instagram_app_id = NULL';
  END IF;

  IF to_regclass('public.platform_meta_app') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'platform_meta_app'
          AND column_name = 'instagram_webhook_path_token'
     ) THEN
    EXECUTE 'UPDATE public.platform_meta_app SET instagram_webhook_path_token = NULL';
  END IF;
END
$retire_instagram_business_login$;

NOTIFY pgrst, 'reload schema';
