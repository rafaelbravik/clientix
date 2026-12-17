-- 9073 — configurable prices and immutable commercial terms per installation.
-- Existing tenant subscriptions keep the exact catalog revision they accepted.

ALTER TABLE public.platform_plan_catalog
  ADD COLUMN IF NOT EXISTS monthly_price_cents bigint,
  ADD COLUMN IF NOT EXISTS annual_price_cents bigint,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.platform_plan_catalog'::regclass
       AND conname = 'platform_plan_catalog_monthly_price_check'
  ) THEN
    ALTER TABLE public.platform_plan_catalog
      ADD CONSTRAINT platform_plan_catalog_monthly_price_check
      CHECK (monthly_price_cents IS NULL OR monthly_price_cents BETWEEN 0 AND 999999999900);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.platform_plan_catalog'::regclass
       AND conname = 'platform_plan_catalog_annual_price_check'
  ) THEN
    ALTER TABLE public.platform_plan_catalog
      ADD CONSTRAINT platform_plan_catalog_annual_price_check
      CHECK (annual_price_cents IS NULL OR annual_price_cents BETWEEN 0 AND 999999999900);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.platform_plan_catalog'::regclass
       AND conname = 'platform_plan_catalog_version_check'
  ) THEN
    ALTER TABLE public.platform_plan_catalog
      ADD CONSTRAINT platform_plan_catalog_version_check CHECK (version > 0);
  END IF;
END
$constraints$;

CREATE TABLE IF NOT EXISTS public.platform_plan_catalog_versions (
  slug text NOT NULL REFERENCES public.platform_plan_catalog(slug) ON DELETE RESTRICT,
  version integer NOT NULL CHECK (version > 0),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  active boolean NOT NULL,
  monthly_price_cents bigint CHECK (monthly_price_cents IS NULL OR monthly_price_cents BETWEEN 0 AND 999999999900),
  annual_price_cents bigint CHECK (annual_price_cents IS NULL OR annual_price_cents BETWEEN 0 AND 999999999900),
  max_users integer CHECK (max_users IS NULL OR max_users > 0),
  max_channels integer CHECK (max_channels IS NULL OR max_channels > 0),
  allowed_channels text[],
  features jsonb NOT NULL CHECK (
    jsonb_typeof(features) = 'object'
    AND features ? 'campaigns' AND jsonb_typeof(features->'campaigns') = 'boolean'
    AND features ? 'ai_agent' AND jsonb_typeof(features->'ai_agent') = 'boolean'
    AND features ? 'voice_calls' AND jsonb_typeof(features->'voice_calls') = 'boolean'
  ),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  PRIMARY KEY (slug, version)
);

-- Published Cloud reference prices approved for the first commercial offer.
-- The empty history check keeps baseline.sql re-applicable without restoring a
-- price that an installation owner intentionally cleared later.
UPDATE public.platform_plan_catalog
   SET monthly_price_cents = CASE slug
     WHEN 'standard' THEN 19700
     WHEN 'pro' THEN 39700
     ELSE monthly_price_cents
   END
 WHERE slug IN ('standard', 'pro')
   AND monthly_price_cents IS NULL
   AND NOT EXISTS (SELECT 1 FROM public.platform_plan_catalog_versions);

ALTER TABLE public.platform_plan_catalog_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_plan_catalog_versions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.platform_plan_catalog_versions TO service_role;

INSERT INTO public.platform_plan_catalog_versions (
  slug, version, name, active, monthly_price_cents, annual_price_cents,
  max_users, max_channels, allowed_channels, features, created_at, created_by
)
SELECT
  slug, version, name, active, monthly_price_cents, annual_price_cents,
  max_users, max_channels, allowed_channels, features, updated_at, updated_by
FROM public.platform_plan_catalog
ON CONFLICT (slug, version) DO NOTHING;

CREATE OR REPLACE FUNCTION public.fn_increment_platform_plan_catalog_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF ROW(
    NEW.name,
    NEW.active,
    NEW.monthly_price_cents,
    NEW.annual_price_cents,
    NEW.max_users,
    NEW.max_channels,
    NEW.allowed_channels,
    NEW.features
  ) IS DISTINCT FROM ROW(
    OLD.name,
    OLD.active,
    OLD.monthly_price_cents,
    OLD.annual_price_cents,
    OLD.max_users,
    OLD.max_channels,
    OLD.allowed_channels,
    OLD.features
  ) THEN
    NEW.version := OLD.version + 1;
  ELSE
    NEW.version := OLD.version;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_store_platform_plan_catalog_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.version <> OLD.version THEN
    INSERT INTO public.platform_plan_catalog_versions (
      slug, version, name, active, monthly_price_cents, annual_price_cents,
      max_users, max_channels, allowed_channels, features, created_by
    ) VALUES (
      NEW.slug, NEW.version, NEW.name, NEW.active, NEW.monthly_price_cents,
      NEW.annual_price_cents, NEW.max_users, NEW.max_channels,
      NEW.allowed_channels, NEW.features, NEW.updated_by
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_increment_platform_plan_catalog_version() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_store_platform_plan_catalog_version() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_increment_platform_plan_catalog_version() TO service_role;
GRANT EXECUTE ON FUNCTION public.fn_store_platform_plan_catalog_version() TO service_role;

DROP TRIGGER IF EXISTS trg_increment_platform_plan_catalog_version ON public.platform_plan_catalog;
CREATE TRIGGER trg_increment_platform_plan_catalog_version
  BEFORE UPDATE ON public.platform_plan_catalog
  FOR EACH ROW EXECUTE FUNCTION public.fn_increment_platform_plan_catalog_version();

DROP TRIGGER IF EXISTS trg_store_platform_plan_catalog_version ON public.platform_plan_catalog;
CREATE TRIGGER trg_store_platform_plan_catalog_version
  AFTER UPDATE ON public.platform_plan_catalog
  FOR EACH ROW EXECUTE FUNCTION public.fn_store_platform_plan_catalog_version();

ALTER TABLE public.tenant_plan_subscriptions
  ADD COLUMN IF NOT EXISTS plan_version integer;

UPDATE public.tenant_plan_subscriptions AS subscription
   SET plan_version = catalog.version
  FROM public.platform_plan_catalog AS catalog
 WHERE subscription.plan_slug = catalog.slug
   AND subscription.plan_version IS NULL;

ALTER TABLE public.tenant_plan_subscriptions
  ALTER COLUMN plan_version SET NOT NULL;

DO $subscription_version_fk$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.tenant_plan_subscriptions'::regclass
       AND conname = 'tenant_plan_subscriptions_plan_version_fkey'
  ) THEN
    ALTER TABLE public.tenant_plan_subscriptions
      ADD CONSTRAINT tenant_plan_subscriptions_plan_version_fkey
      FOREIGN KEY (plan_slug, plan_version)
      REFERENCES public.platform_plan_catalog_versions (slug, version)
      ON DELETE RESTRICT;
  END IF;
END
$subscription_version_fk$;

CREATE OR REPLACE FUNCTION public.fn_set_tenant_subscription_plan_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_current_version integer;
  v_adopt_current boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_adopt_current := true;
  ELSE
    v_adopt_current := NEW.plan_slug IS DISTINCT FROM OLD.plan_slug
      OR NEW.plan_version IS NULL
      OR NEW.current_period_starts_at > OLD.current_period_starts_at;
  END IF;

  IF v_adopt_current THEN
    SELECT version
      INTO v_current_version
      FROM public.platform_plan_catalog
     WHERE slug = NEW.plan_slug
       AND active IS TRUE;

    IF v_current_version IS NULL THEN
      RAISE EXCEPTION 'plan_unavailable' USING ERRCODE = '22023';
    END IF;

    NEW.plan_version := v_current_version;
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.platform_plan_catalog_versions
     WHERE slug = NEW.plan_slug
       AND version = NEW.plan_version
  ) THEN
    RAISE EXCEPTION 'plan_version_unavailable' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_set_tenant_subscription_plan_version() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_set_tenant_subscription_plan_version() TO service_role;

DROP TRIGGER IF EXISTS trg_set_tenant_subscription_plan_version ON public.tenant_plan_subscriptions;
CREATE TRIGGER trg_set_tenant_subscription_plan_version
  BEFORE INSERT OR UPDATE OF plan_slug, plan_version, current_period_starts_at ON public.tenant_plan_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.fn_set_tenant_subscription_plan_version();

COMMENT ON TABLE public.platform_plan_catalog_versions IS
  'Histórico imutável de preço, cotas e recursos dos planos configurados nesta instalação. Assinaturas registram a revisão aceita.';
COMMENT ON COLUMN public.platform_plan_catalog.monthly_price_cents IS
  'Preço de referência mensal em BRL centavos para novas assinaturas; NULL significa que não foi configurado.';
COMMENT ON COLUMN public.platform_plan_catalog.annual_price_cents IS
  'Preço de referência anual em BRL centavos para novas assinaturas; NULL significa que não foi configurado.';
COMMENT ON COLUMN public.platform_plan_catalog.version IS
  'Revisão atual. Toda mudança comercial ou de quota cria uma nova linha imutável no histórico.';
COMMENT ON COLUMN public.tenant_plan_subscriptions.plan_version IS
  'Revisão de preço, cotas e recursos vinculada à assinatura; editar o catálogo não altera contratos existentes.';

NOTIFY pgrst, 'reload schema';
