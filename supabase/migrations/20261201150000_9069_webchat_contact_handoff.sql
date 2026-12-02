-- 9069 · Continuidade de um atendimento de outro canal para o WebChat.
-- O convite guarda apenas o hash de uma chave aleatória de uso único. O contato
-- e a conversa de origem são escolhidos no servidor, nunca pelo navegador.

create table if not exists public.webchat_handoffs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  source_conversation_id uuid not null references public.conversations(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  webchat_channel_session_id uuid not null references public.channel_sessions(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  webchat_conversation_id uuid references public.conversations(id) on delete cascade,
  constraint webchat_handoffs_expiry_after_creation check (expires_at > created_at),
  constraint webchat_handoffs_redeemed_pair check
    ((redeemed_at is null) = (webchat_conversation_id is null))
);

create index if not exists webchat_handoffs_org_source_created_idx
  on public.webchat_handoffs (organization_id, source_conversation_id, created_at desc);
create index if not exists webchat_handoffs_org_expiry_idx
  on public.webchat_handoffs (organization_id, expires_at);

alter table public.webchat_handoffs enable row level security;
revoke all on public.webchat_handoffs from public, anon, authenticated;
grant all on public.webchat_handoffs to service_role;

create or replace function public.fn_webchat_handoff_issue(
  p_organization_id uuid,
  p_source_conversation_id uuid,
  p_created_by_user_id uuid,
  p_token_hash text,
  p_expires_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contact_id uuid;
  v_webchat_session_id uuid;
  v_widget_public_id uuid;
  v_handoff_id uuid;
begin
  if p_token_hash is null
     or p_expires_at is null
     or p_token_hash !~ '^[a-f0-9]{64}$'
     or p_expires_at <= clock_timestamp()
     or p_expires_at > clock_timestamp() + interval '24 hours' then
    return null;
  end if;

  select s.id, s.webchat_public_id
    into v_webchat_session_id, v_widget_public_id
    from public.channel_sessions s
   where s.organization_id = p_organization_id
     and s.provider = 'webchat'
     and s.status = 'WORKING'
     and s.archived_at is null
   order by s.created_at asc, s.id asc
   limit 1
   for update;
  if v_webchat_session_id is null or v_widget_public_id is null then
    return null;
  end if;

  select c.contact_id
    into v_contact_id
    from public.conversations c
    join public.contacts ct
      on ct.organization_id = c.organization_id and ct.id = c.contact_id
   where c.organization_id = p_organization_id
     and c.id = p_source_conversation_id
     and c.channel <> 'webchat'
     and c.is_group = false
     and c.status not in ('closed', 'resolved', 'archived')
     and ct.is_blocked = false
     and ct.is_anonymized = false
     and ct.is_merged_into is null
   for update of c, ct;
  if v_contact_id is null then
    return null;
  end if;

  -- Convites vencidos há mais de 30 dias deixam de precisar da chave de auditoria.
  delete from public.webchat_handoffs
   where organization_id = p_organization_id
     and expires_at <= clock_timestamp() - interval '30 days';

  insert into public.webchat_handoffs (
    organization_id,
    source_conversation_id,
    contact_id,
    webchat_channel_session_id,
    token_hash,
    created_by_user_id,
    expires_at
  ) values (
    p_organization_id,
    p_source_conversation_id,
    v_contact_id,
    v_webchat_session_id,
    p_token_hash,
    p_created_by_user_id,
    p_expires_at
  ) returning id into v_handoff_id;

  return jsonb_build_object(
    'handoff_id', v_handoff_id,
    'widget_public_id', v_widget_public_id
  );
end;
$$;

create or replace function public.fn_webchat_handoff_redeem(
  p_token_hash text,
  p_widget_public_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handoff public.webchat_handoffs%rowtype;
  v_conversation_id uuid;
begin
  if p_token_hash !~ '^[a-f0-9]{64}$' then
    return null;
  end if;

  select h.*
    into v_handoff
    from public.webchat_handoffs h
    join public.channel_sessions s
      on s.id = h.webchat_channel_session_id
     and s.organization_id = h.organization_id
   where h.token_hash = p_token_hash
     and h.expires_at > clock_timestamp()
     and h.redeemed_at is null
     and s.webchat_public_id = p_widget_public_id
     and s.provider = 'webchat'
     and s.status = 'WORKING'
     and s.archived_at is null
   for update of h;
  if not found then
    return null;
  end if;

  -- Serializa convites simultâneos da mesma pessoa para respeitar a unicidade
  -- (contato, sessão) e impedir duas conversas WebChat concorrentes.
  perform 1
    from public.contacts c
   where c.organization_id = v_handoff.organization_id
     and c.id = v_handoff.contact_id
     and c.is_blocked = false
     and c.is_anonymized = false
     and c.is_merged_into is null
   for update;
  if not found then
    return null;
  end if;

  if not exists (
    select 1
      from public.conversations c
     where c.organization_id = v_handoff.organization_id
       and c.id = v_handoff.source_conversation_id
       and c.contact_id = v_handoff.contact_id
       and c.channel <> 'webchat'
       and c.is_group = false
  ) then
    return null;
  end if;

  select c.id
    into v_conversation_id
    from public.conversations c
   where c.organization_id = v_handoff.organization_id
     and c.contact_id = v_handoff.contact_id
     and c.channel_session_id = v_handoff.webchat_channel_session_id
     and c.channel = 'webchat'
     and c.is_group = false
   order by c.created_at asc, c.id asc
   limit 1
   for update;

  if v_conversation_id is null then
    v_conversation_id := gen_random_uuid();
    insert into public.conversations (
      id,
      organization_id,
      contact_id,
      channel_session_id,
      channel,
      status,
      provider_conversation_id,
      metadata
    ) values (
      v_conversation_id,
      v_handoff.organization_id,
      v_handoff.contact_id,
      v_handoff.webchat_channel_session_id,
      'webchat',
      'open',
      v_conversation_id::text,
      jsonb_build_object('source', 'webchat_handoff')
    );
  end if;

  update public.webchat_handoffs
     set redeemed_at = clock_timestamp(),
         webchat_conversation_id = v_conversation_id
   where id = v_handoff.id
     and redeemed_at is null;
  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'handoff_id', v_handoff.id,
    'organization_id', v_handoff.organization_id,
    'source_conversation_id', v_handoff.source_conversation_id,
    'conversation_id', v_conversation_id,
    'channel_session_id', v_handoff.webchat_channel_session_id
  );
end;
$$;

revoke execute on function public.fn_webchat_handoff_issue(uuid, uuid, uuid, text, timestamptz)
  from public, anon, authenticated;
revoke execute on function public.fn_webchat_handoff_redeem(text, uuid)
  from public, anon, authenticated;
grant execute on function public.fn_webchat_handoff_issue(uuid, uuid, uuid, text, timestamptz)
  to service_role;
grant execute on function public.fn_webchat_handoff_redeem(text, uuid)
  to service_role;

comment on table public.webchat_handoffs is
  'Convites de uso único que levam uma conversa de outro canal ao WebChat sem criar outro contato. Armazena somente o hash da chave.';

notify pgrst, 'reload schema';
