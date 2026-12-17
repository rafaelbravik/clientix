-- LIC-04: editable commercial references for installation reseller licenses.
-- This catalog exists only in the private Vendor Control Plane database.

create table if not exists control_plane.licensing_plan_catalog (
  plan text primary key check (plan in ('standard', 'pro', 'enterprise')),
  slug text not null unique check (slug in ('reseller_start', 'reseller_pro', 'white_label')),
  display_name text not null,
  annual_price_cents bigint check (
    annual_price_cents is null or annual_price_cents between 0 and 100000000000
  ),
  max_tenants_limit integer check (
    max_tenants_limit is null or max_tenants_limit between 1 and 1000000
  ),
  resale_allowed boolean not null default true,
  white_label boolean not null default false,
  updated_by text,
  updated_at timestamptz not null default now(),
  constraint ck_licensing_plan_catalog_mapping check (
    (plan = 'standard' and slug = 'reseller_start' and not white_label
      and max_tenants_limit is not null)
    or
    (plan = 'pro' and slug = 'reseller_pro' and not white_label
      and max_tenants_limit is not null)
    or
    (plan = 'enterprise' and slug = 'white_label' and white_label
      and max_tenants_limit is null)
  ),
  constraint ck_licensing_plan_catalog_required_price check (
    plan = 'enterprise' or annual_price_cents is not null
  )
);

insert into control_plane.licensing_plan_catalog
  (plan, slug, display_name, annual_price_cents, max_tenants_limit, resale_allowed, white_label)
values
  ('standard', 'reseller_start', 'Revenda Start', 69700, 3, true, false),
  ('pro', 'reseller_pro', 'Revenda Pro', 149090, 10, true, false),
  ('enterprise', 'white_label', 'White Label', null, null, true, true)
on conflict (plan) do nothing;

create or replace function control_plane.enforce_reseller_license_catalog()
returns trigger
language plpgsql
set search_path = control_plane, pg_catalog, pg_temp
as $$
declare
  v_plan control_plane.licensing_plan_catalog%rowtype;
begin
  if new.license_type <> 'partner' then
    return new;
  end if;

  select * into v_plan
    from control_plane.licensing_plan_catalog
   where plan = new.plan
   for share;

  if not found or not v_plan.resale_allowed then
    raise exception 'reseller plan is not available';
  end if;
  if new.white_label is distinct from v_plan.white_label then
    raise exception 'license white-label entitlement does not match the selected plan';
  end if;
  if not new.resale_allowed then
    raise exception 'reseller license must allow resale';
  end if;
  if v_plan.white_label then
    if new.max_tenants is not null then
      raise exception 'White Label license must have unlimited tenant capacity';
    end if;
  elsif new.max_tenants is null
     or new.max_tenants > v_plan.max_tenants_limit then
    raise exception 'tenant count exceeds the selected reseller plan capacity';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_reseller_license_insert
  on control_plane.licensing_licenses;
create trigger trg_validate_reseller_license_insert
  before insert on control_plane.licensing_licenses
  for each row execute function control_plane.enforce_reseller_license_catalog();

drop trigger if exists trg_validate_reseller_license_update
  on control_plane.licensing_licenses;
create trigger trg_validate_reseller_license_update
  before update of license_type, plan, max_tenants, resale_allowed, white_label
  on control_plane.licensing_licenses
  for each row execute function control_plane.enforce_reseller_license_catalog();

create or replace function control_plane.enforce_reseller_annual_billing_cycle()
returns trigger
language plpgsql
set search_path = control_plane, pg_catalog, pg_temp
as $$
begin
  perform 1
    from control_plane.licensing_licenses
   where id = new.license_id and license_type = 'partner'
   for share;
  if found and new.billing_cycle <> 'ANNUAL' then
    raise exception 'reseller license billing must be annual';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_reseller_billing_cycle_annual_insert
  on control_plane.billing_subscriptions;
create trigger trg_reseller_billing_cycle_annual_insert
  before insert
  on control_plane.billing_subscriptions
  for each row execute function control_plane.enforce_reseller_annual_billing_cycle();

drop trigger if exists trg_reseller_billing_cycle_annual_update
  on control_plane.billing_subscriptions;
create trigger trg_reseller_billing_cycle_annual_update
  before update of license_id, billing_cycle
  on control_plane.billing_subscriptions
  for each row execute function control_plane.enforce_reseller_annual_billing_cycle();

create or replace function control_plane.enforce_reseller_catalog_integrity()
returns trigger
language plpgsql
set search_path = control_plane, pg_catalog, pg_temp
as $$
declare
  v_other_price bigint;
begin
  perform pg_advisory_xact_lock(87512026, 7);

  if new.plan = 'enterprise' and new.annual_price_cents is not null then
    select annual_price_cents into v_other_price
      from control_plane.licensing_plan_catalog where plan = 'pro';
    if v_other_price is not null and new.annual_price_cents <= v_other_price then
      raise exception 'White Label reference price must be higher than Revenda Pro';
    end if;
  elsif new.plan = 'pro' and new.annual_price_cents is not null then
    select annual_price_cents into v_other_price
      from control_plane.licensing_plan_catalog where plan = 'enterprise';
    if v_other_price is not null and v_other_price <= new.annual_price_cents then
      raise exception 'Revenda Pro reference price must stay below White Label';
    end if;
  end if;

  if new.plan <> 'enterprise' then
    if exists (
      select 1
        from control_plane.licensing_licenses
       where license_type = 'partner'
         and plan = new.plan
         and (max_tenants is null or max_tenants > new.max_tenants_limit)
    ) then
      raise exception 'capacity cannot be lower than an already issued reseller license';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_reseller_catalog_integrity
  on control_plane.licensing_plan_catalog;
create trigger trg_reseller_catalog_integrity
  before update of annual_price_cents, max_tenants_limit
  on control_plane.licensing_plan_catalog
  for each row execute function control_plane.enforce_reseller_catalog_integrity();

revoke all on function control_plane.enforce_reseller_license_catalog() from public;
revoke all on function control_plane.enforce_reseller_annual_billing_cycle() from public;
revoke all on function control_plane.enforce_reseller_catalog_integrity() from public;

revoke all on control_plane.licensing_plan_catalog from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on control_plane.licensing_plan_catalog from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on control_plane.licensing_plan_catalog from authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'clientix_control_plane') then
    execute 'grant select, update on control_plane.licensing_plan_catalog to clientix_control_plane';
    execute 'revoke insert, delete, truncate on control_plane.licensing_plan_catalog from clientix_control_plane';
  end if;
end;
$$;
