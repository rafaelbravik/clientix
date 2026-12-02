import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { sql } from "./gov-helpers";

const ORG_A = randomUUID();
const ORG_B = randomUUID();
const USER_A = randomUUID();
const USER_B = randomUUID();
const SOURCE_SESSION_B = randomUUID();
const WEBCHAT_SESSION_B = randomUUID();
const WEBCHAT_PUBLIC_ID_B = randomUUID();
const CONTACT_B = randomUUID();
const CONVERSATION_B = randomUUID();
const HANDOFF_B = randomUUID();

beforeAll(() => {
  const tag = randomUUID();
  sql(`
    insert into auth.users (id, email) values
      ('${USER_A}', 'webchat-rls-a-${tag}@invariant.test'),
      ('${USER_B}', 'webchat-rls-b-${tag}@invariant.test');
    insert into public.organizations (id, slug, legal_name, display_name, settings) values
      ('${ORG_A}', 'webchat-rls-a-${tag}', 'WebChat RLS A', 'WebChat RLS A', '{"plan":"enterprise"}'::jsonb),
      ('${ORG_B}', 'webchat-rls-b-${tag}', 'WebChat RLS B', 'WebChat RLS B', '{"plan":"enterprise"}'::jsonb);
    insert into public.user_organizations (user_id, organization_id, role, accepted_at) values
      ('${USER_A}', '${ORG_A}', 'agent', now()),
      ('${USER_B}', '${ORG_B}', 'agent', now());
    insert into public.channel_sessions (
      id, organization_id, provider, webchat_public_id, waha_session_name,
      webhook_secret_encrypted, display_name, status
    ) values
      ('${SOURCE_SESSION_B}', '${ORG_B}', 'waha', null, 'webchat-rls-${tag}', decode('00','hex'), 'Origem', 'WORKING'),
      ('${WEBCHAT_SESSION_B}', '${ORG_B}', 'webchat', '${WEBCHAT_PUBLIC_ID_B}', null, null, 'WebChat', 'WORKING');
    insert into public.contacts (id, organization_id, display_name)
      values ('${CONTACT_B}', '${ORG_B}', 'Contato privado B');
    insert into public.conversations (
      id, organization_id, contact_id, channel_session_id, channel,
      provider_conversation_id, status, is_group
    ) values (
      '${CONVERSATION_B}', '${ORG_B}', '${CONTACT_B}', '${SOURCE_SESSION_B}',
      'whatsapp', '${CONVERSATION_B}', 'open', false
    );
    insert into public.webchat_handoffs (
      id, organization_id, source_conversation_id, contact_id,
      webchat_channel_session_id, token_hash, expires_at
    ) values (
      '${HANDOFF_B}', '${ORG_B}', '${CONVERSATION_B}', '${CONTACT_B}',
      '${WEBCHAT_SESSION_B}', repeat('ab', 32), now() + interval '1 hour'
    );
    insert into public.webchat_auto_invites (
      organization_id, contact_id, source_conversation_id, source_message_id, handoff_id
    ) values (
      '${ORG_B}', '${CONTACT_B}', '${CONVERSATION_B}', '${randomUUID()}', '${HANDOFF_B}'
    );
  `);
});

function erroComoUsuario(userId: string, tabela: string, organizationId: string): string {
  try {
    sql(`
      set role authenticated;
      select set_config('request.jwt.claims', '{"sub":"${userId}"}', false);
      select count(*) from public.${tabela} where organization_id = '${organizationId}';
    `);
  } catch (error) {
    const detail = error as { stderr?: Buffer | string; message?: string };
    return `${detail.stderr ?? ""}${detail.message ?? ""}`;
  }
  throw new Error(`authenticated conseguiu ler ${tabela} de ${organizationId}`);
}

describe("convite automático WebChat: fronteira server-only", () => {
  it("mantém as duas tabelas privadas com RLS forçada e grants somente do fluxo de servidor", () => {
    const result = sql(`
      select
        (select relrowsecurity::text || '|' || relforcerowsecurity::text
           from pg_class where oid = 'public.webchat_auto_invites'::regclass) || '|' ||
        has_table_privilege('anon','public.webchat_auto_invites','SELECT')::text || ',' ||
        has_table_privilege('authenticated','public.webchat_auto_invites','SELECT')::text || ',' ||
        has_table_privilege('service_role','public.webchat_auto_invites','SELECT')::text || '|' ||
        has_table_privilege('anon','public.webchat_auto_invites','INSERT')::text || ',' ||
        has_table_privilege('authenticated','public.webchat_auto_invites','INSERT')::text || ',' ||
        has_table_privilege('service_role','public.webchat_auto_invites','INSERT')::text || '|' ||
        (select relrowsecurity::text || '|' || relforcerowsecurity::text
           from pg_class where oid = 'public.webchat_handoffs'::regclass) || '|' ||
        has_table_privilege('anon','public.webchat_handoffs','SELECT')::text || ',' ||
        has_table_privilege('authenticated','public.webchat_handoffs','SELECT')::text || ',' ||
        has_table_privilege('service_role','public.webchat_handoffs','SELECT')::text || '|' ||
        has_table_privilege('anon','public.webchat_handoffs','INSERT')::text || ',' ||
        has_table_privilege('authenticated','public.webchat_handoffs','INSERT')::text || ',' ||
        has_table_privilege('service_role','public.webchat_handoffs','INSERT')::text;
    `);

    expect(result).toBe("true|true|false,false,false|false,false,false|true|true|false,false,true|false,false,true");
  });

  it.each([
    ["webchat_auto_invites", USER_A],
    ["webchat_handoffs", USER_A],
  ] as const)("JWT de A recebe permission denied ao contar linhas de B em %s", (tabela, userId) => {
    const rowsExist = sql(`
      select count(*) from public.${tabela} where organization_id = '${ORG_B}';
    `);
    expect(rowsExist).toBe("1");
    expect(erroComoUsuario(userId, tabela, ORG_B)).toMatch(/permission denied/i);
  });

  it("libera a reserva somente pela função ao service_role", () => {
    const result = sql(`
      select
        has_function_privilege('anon','public.fn_webchat_auto_invite_reserve(uuid,uuid,text,timestamptz)','EXECUTE')::text || '|' ||
        has_function_privilege('authenticated','public.fn_webchat_auto_invite_reserve(uuid,uuid,text,timestamptz)','EXECUTE')::text || '|' ||
        has_function_privilege('service_role','public.fn_webchat_auto_invite_reserve(uuid,uuid,text,timestamptz)','EXECUTE')::text;
    `);

    expect(result).toBe("false|false|true");
  });
});
