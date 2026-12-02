-- 9070 · Um convite automático ao WebChat na primeira resposta de uma conversa nova.
-- O registro retém somente IDs para impedir reenvio ao mesmo contato na organização.

create table if not exists public.webchat_auto_invites (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  source_conversation_id uuid not null,
  source_message_id uuid not null,
  handoff_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  constraint webchat_auto_invites_org_contact_pk primary key (organization_id, contact_id),
  constraint webchat_auto_invites_org_source_message_uq unique (organization_id, source_message_id),
  constraint webchat_auto_invites_handoff_uq unique (handoff_id)
);

alter table public.webchat_auto_invites enable row level security;
alter table public.webchat_auto_invites force row level security;
alter table public.webchat_handoffs force row level security;
create index if not exists webchat_handoffs_org_contact_idx
  on public.webchat_handoffs (organization_id, contact_id);
revoke all on public.webchat_auto_invites from public, anon, authenticated, service_role;

-- A anonimização deve remover tanto o registro de deduplicação quanto o hash do
-- link de transferência. O vínculo ao contato é dado pessoal indireto e o hash
-- continua sendo uma credencial de uso único enquanto estiver válido.
create or replace function public.fn_webchat_redact_contact_tokens()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_anonymized and not old.is_anonymized then
    delete from public.webchat_auto_invites
     where organization_id = new.organization_id
       and contact_id = new.id;
    delete from public.webchat_handoffs
     where organization_id = new.organization_id
       and contact_id = new.id;
  end if;
  return new;
end;
$$;

revoke execute on function public.fn_webchat_redact_contact_tokens() from public, anon, authenticated, service_role;
drop trigger if exists trg_webchat_redact_contact_tokens on public.contacts;
create trigger trg_webchat_redact_contact_tokens
  after update of is_anonymized on public.contacts
  for each row
  when (new.is_anonymized and not old.is_anonymized)
  execute function public.fn_webchat_redact_contact_tokens();

create or replace function public.fn_webchat_auto_invite_reserve(
  p_organization_id uuid,
  p_source_message_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source_conversation_id uuid;
  v_contact_id uuid;
  v_source_channel text;
  v_source_is_group boolean;
  v_source_status text;
  v_source_created_at timestamptz;
  v_message_created_at timestamptz;
  v_first_message_id uuid;
  v_contact_blocked boolean;
  v_contact_anonymized boolean;
  v_contact_merged_into uuid;
  v_webchat_session_id uuid;
  v_widget_public_id uuid;
  v_enabled_at_text text;
  v_enabled_at timestamptz;
  v_existing_handoff_id uuid;
  v_existing_expires_at timestamptz;
  v_existing_webchat_session_id uuid;
  v_existing_widget_public_id uuid;
  v_handoff_id uuid := gen_random_uuid();
begin
  if p_organization_id is null
     or p_source_message_id is null
     or p_token_hash is null
     or p_token_hash !~ '^[a-f0-9]{64}$'
     or p_expires_at is null
     or p_expires_at <= clock_timestamp()
     or p_expires_at > clock_timestamp() + interval '24 hours' then
    return null;
  end if;

  select c.id, c.contact_id, c.channel, c.is_group, c.status, c.created_at, m.created_at
    into v_source_conversation_id, v_contact_id, v_source_channel, v_source_is_group,
         v_source_status, v_source_created_at, v_message_created_at
    from public.messages m
    join public.conversations c
      on c.organization_id = m.organization_id and c.id = m.conversation_id
   where m.organization_id = p_organization_id
     and m.id = p_source_message_id
     and m.direction = 'inbound'
   for update of c, m;
  if not found
     or v_source_channel = 'webchat'
     or v_source_is_group
     or v_source_status in ('closed', 'resolved', 'archived') then
    return null;
  end if;

  select ct.is_blocked, ct.is_anonymized, ct.is_merged_into
    into v_contact_blocked, v_contact_anonymized, v_contact_merged_into
    from public.contacts ct
   where ct.organization_id = p_organization_id
     and ct.id = v_contact_id
   for update;
  if not found or v_contact_blocked or v_contact_anonymized or v_contact_merged_into is not null then
    return null;
  end if;

  select s.id, s.webchat_public_id, s.metadata ->> 'webchat_auto_invite_enabled_at'
    into v_webchat_session_id, v_widget_public_id, v_enabled_at_text
    from public.channel_sessions s
   where s.organization_id = p_organization_id
     and s.provider = 'webchat'
     and s.status = 'WORKING'
     and s.archived_at is null
     and s.metadata ->> 'webchat_auto_invite_on_first_contact' = 'true'
   order by s.created_at asc, s.id asc
   limit 1
   for update;
  if v_webchat_session_id is null or v_widget_public_id is null or v_enabled_at_text is null then
    return null;
  end if;

  begin
    v_enabled_at := v_enabled_at_text::timestamptz;
  exception when invalid_datetime_format or datetime_field_overflow then
    return null;
  end;
  if v_source_created_at < v_enabled_at or v_message_created_at < v_enabled_at then
    return null;
  end if;

  select m.id
    into v_first_message_id
    from public.messages m
   where m.organization_id = p_organization_id
     and m.conversation_id = v_source_conversation_id
     and m.direction = 'inbound'
     and coalesce(m.metadata ->> 'historico_importado', 'false') <> 'true'
     and m.metadata ->> 'importacao_id' is null
   order by m.created_at asc, m.id asc
   limit 1;
  if v_first_message_id is distinct from p_source_message_id then
    return null;
  end if;

  select a.handoff_id
    into v_existing_handoff_id
    from public.webchat_auto_invites a
   where a.organization_id = p_organization_id
     and a.source_message_id = p_source_message_id;
  if found then
    select h.expires_at, h.webchat_channel_session_id, s.webchat_public_id
      into v_existing_expires_at, v_existing_webchat_session_id, v_existing_widget_public_id
      from public.webchat_handoffs h
      join public.channel_sessions s
        on s.organization_id = h.organization_id and s.id = h.webchat_channel_session_id
     where h.organization_id = p_organization_id
       and h.id = v_existing_handoff_id
       and s.status = 'WORKING'
       and s.archived_at is null
       and s.metadata ->> 'webchat_auto_invite_on_first_contact' = 'true';
    if found and v_existing_expires_at > clock_timestamp() then
      return jsonb_build_object(
        'status', 'reserved',
        'handoff_id', v_existing_handoff_id,
        'source_conversation_id', v_source_conversation_id,
        'widget_public_id', v_existing_widget_public_id,
        'expires_at', v_existing_expires_at
      );
    end if;
    return jsonb_build_object('status', 'already_invited');
  end if;

  if exists (
    with recursive aliases(id) as (
      select v_contact_id
      union all
      select ct.id
        from public.contacts ct
        join aliases a on ct.is_merged_into = a.id
       where ct.organization_id = p_organization_id
    )
    select 1
      from public.webchat_auto_invites a
     where a.organization_id = p_organization_id
       and a.contact_id in (select id from aliases)
  ) or exists (
    with recursive aliases(id) as (
      select v_contact_id
      union all
      select ct.id
        from public.contacts ct
        join aliases a on ct.is_merged_into = a.id
       where ct.organization_id = p_organization_id
    )
    select 1
      from public.webchat_handoffs h
     where h.organization_id = p_organization_id
       and h.contact_id in (select id from aliases)
  ) then
    return jsonb_build_object('status', 'already_invited');
  end if;

  begin
    insert into public.webchat_handoffs (
      id,
      organization_id,
      source_conversation_id,
      contact_id,
      webchat_channel_session_id,
      token_hash,
      expires_at
    ) values (
      v_handoff_id,
      p_organization_id,
      v_source_conversation_id,
      v_contact_id,
      v_webchat_session_id,
      p_token_hash,
      p_expires_at
    );

    insert into public.webchat_auto_invites (
      organization_id,
      contact_id,
      source_conversation_id,
      source_message_id,
      handoff_id
    ) values (
      p_organization_id,
      v_contact_id,
      v_source_conversation_id,
      p_source_message_id,
      v_handoff_id
    );
  exception when unique_violation then
    select a.handoff_id
      into v_existing_handoff_id
      from public.webchat_auto_invites a
     where a.organization_id = p_organization_id
       and a.source_message_id = p_source_message_id;
    if found then
      select h.expires_at, h.webchat_channel_session_id, s.webchat_public_id
        into v_existing_expires_at, v_existing_webchat_session_id, v_existing_widget_public_id
        from public.webchat_handoffs h
        join public.channel_sessions s
          on s.organization_id = h.organization_id and s.id = h.webchat_channel_session_id
       where h.organization_id = p_organization_id
         and h.id = v_existing_handoff_id
         and s.status = 'WORKING'
         and s.archived_at is null;
      if found and v_existing_expires_at > clock_timestamp() then
        return jsonb_build_object(
          'status', 'reserved',
          'handoff_id', v_existing_handoff_id,
          'source_conversation_id', v_source_conversation_id,
          'widget_public_id', v_existing_widget_public_id,
          'expires_at', v_existing_expires_at
        );
      end if;
    end if;
    return jsonb_build_object('status', 'already_invited');
  end;

  update public.messages
     set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
       'webchat_auto_invite_source', true,
       'webchat_handoff_id', v_handoff_id
     )
   where organization_id = p_organization_id
     and id = p_source_message_id;

  return jsonb_build_object(
    'status', 'reserved',
    'handoff_id', v_handoff_id,
    'source_conversation_id', v_source_conversation_id,
    'widget_public_id', v_widget_public_id,
    'expires_at', p_expires_at
  );
end;
$$;

revoke execute on function public.fn_webchat_auto_invite_reserve(uuid, uuid, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.fn_webchat_auto_invite_reserve(uuid, uuid, text, timestamptz)
  to service_role;

comment on table public.webchat_auto_invites is
  'Registro privado e sem conteúdo de convites automáticos: no máximo um por contato/organização, mesmo após o link expirar.';

notify pgrst, 'reload schema';
