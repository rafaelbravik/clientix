import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { lastLine, sql } from "./gov-helpers";

function newOrg(): string {
  const slug = `inv-webchat-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  sql(`
    insert into public.organizations (slug, legal_name, display_name, settings)
    values ('${slug}', 'WebChat invariant', 'WebChat invariant', '{"plan":"pro"}'::jsonb);
  `);
  return sql(`select id from public.organizations where slug = '${slug}'`).trim();
}

function insertWebchat(input: {
  org: string;
  publicId: string;
  status?: "WORKING" | "STOPPED";
  metadata?: Record<string, unknown>;
}): string {
  const status = input.status ?? "WORKING";
  const metadata = JSON.stringify(input.metadata ?? {});
  sql(`
    insert into public.channel_sessions (
      organization_id, provider, webchat_public_id, waha_session_name,
      webhook_secret_encrypted, display_name, status, metadata
    ) values (
      '${input.org}', 'webchat', '${input.publicId}', null, null, 'WebChat', '${status}', '${metadata}'::jsonb
    );
  `);
  return sql(`select id from public.channel_sessions where webchat_public_id = '${input.publicId}'`).trim();
}

function insertSourceChannel(org: string): string {
  const sessionName = `webchat-invite-${randomUUID()}`;
  return lastLine(sql(`
    insert into public.channel_sessions (
      organization_id, provider, waha_session_name, webhook_secret_encrypted,
      display_name, status
    ) values ('${org}', 'waha', '${sessionName}', decode('00','hex'), 'Canal de origem', 'WORKING');
    select id from public.channel_sessions where waha_session_name = '${sessionName}';
  `));
}

function insertSourceConversation(input: {
  org: string;
  sessionId: string;
  contactId: string;
  conversationId: string;
  messageId: string;
  createdAt?: string;
}): void {
  const createdAt = input.createdAt ? `'${input.createdAt}'::timestamptz` : "clock_timestamp()";
  sql(`
    insert into public.conversations (
      id, organization_id, contact_id, channel_session_id, channel,
      provider_conversation_id, status, is_group, created_at
    ) values (
      '${input.conversationId}', '${input.org}', '${input.contactId}', '${input.sessionId}',
      'whatsapp', '${input.conversationId}', 'open', false, ${createdAt}
    );
    insert into public.messages (
      id, organization_id, conversation_id, channel_session_id, contact_id,
      type, direction, body, created_at
    ) values (
      '${input.messageId}', '${input.org}', '${input.conversationId}', '${input.sessionId}',
      '${input.contactId}', 'text', 'inbound', 'Mensagem de teste', ${createdAt}
    );
  `);
}

function reserve(org: string, messageId: string): string {
  return lastLine(sql(`
    set role service_role;
    select coalesce(
      public.fn_webchat_auto_invite_reserve(
        '${org}', '${messageId}', repeat('ab', 32), clock_timestamp() + interval '23 hours'
      ) ->> 'status',
      'NULL'
    );
  `));
}

function errorFrom(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    const detail = error as { stderr?: Buffer | string; message?: string };
    return `${detail.stderr ?? ""}${detail.message ?? ""}`;
  }
  throw new Error("a inserção passou; a restrição esperada não foi aplicada");
}

describe("0511 · contrato de schema do WebChat", () => {
  it("reutiliza channel_sessions e mantém a identidade pública única e não secreta", () => {
    const columns = sql(`
      select column_name || '|' || is_nullable
        from information_schema.columns
       where table_schema = 'public' and table_name = 'channel_sessions'
         and column_name in ('webchat_public_id', 'webhook_secret_encrypted')
       order by column_name;
    `).trim();
    expect(columns).toContain("webchat_public_id|YES");
    expect(columns).toContain("webhook_secret_encrypted|YES");

    const orgA = newOrg();
    const publicId = "aaaaaaaa-1111-4111-8111-111111111111";
    const sessionId = insertWebchat({ org: orgA, publicId });
    expect(sessionId).toMatch(/^[0-9a-f-]{36}$/i);

    const duplicateInOrg = errorFrom(() =>
      insertWebchat({ org: orgA, publicId: "aaaaaaaa-1111-4111-8111-111111111112" }),
    );
    expect(duplicateInOrg).toMatch(/channel_sessions_webchat_org_active_unique/);

    const orgB = newOrg();
    const duplicatePublicId = errorFrom(() => insertWebchat({ org: orgB, publicId }));
    expect(duplicatePublicId).toMatch(/channel_sessions_webchat_public_id_unique/);
  });

  it("aceita conversa WebChat na mesma sessão tenant-aware que o Inbox consulta", () => {
    const org = newOrg();
    const publicId = "bbbbbbbb-2222-4222-8222-222222222222";
    const sessionId = insertWebchat({ org, publicId });
    const contactId = lastLine(sql(`
      insert into public.contacts (organization_id, name, display_name, source)
      values ('${org}', 'Visitante', 'Visitante', 'webchat');
      select id from public.contacts where organization_id = '${org}' order by created_at desc limit 1;
    `));
    const conversationId = "cccccccc-3333-4333-8333-333333333333";
    sql(`
      insert into public.conversations (
        id, organization_id, contact_id, channel_session_id, channel,
        provider_conversation_id, status
      ) values (
        '${conversationId}', '${org}', '${contactId}', '${sessionId}', 'webchat',
        '${conversationId}', 'open'
      );
    `);
    expect(
      sql(`select organization_id || '|' || channel || '|' || channel_session_id from public.conversations where id = '${conversationId}'`),
    ).toBe(`${org}|webchat|${sessionId}`);
  });

  it("disabled é um estado válido, mas segue separado da identidade pública", () => {
    const org = newOrg();
    const publicId = "dddddddd-4444-4444-8444-444444444444";
    const id = insertWebchat({ org, publicId, status: "STOPPED" });
    expect(sql(`select status || '|' || webchat_public_id from public.channel_sessions where id = '${id}'`)).toBe(
      `STOPPED|${publicId}`,
    );
  });

  it("as RPCs de convite recusam usar conversa e mensagem de outro tenant", () => {
    const orgA = newOrg();
    const orgB = newOrg();
    insertWebchat({ org: orgA, publicId: randomUUID() });
    const sourceSessionB = insertSourceChannel(orgB);
    const contactB = randomUUID();
    sql(`
      insert into public.contacts (id, organization_id, name, display_name, source)
      values ('${contactB}', '${orgB}', 'Cliente B', 'Cliente B', 'webchat-rls');
    `);

    const conversationB = randomUUID();
    const messageB = randomUUID();
    insertSourceConversation({
      org: orgB,
      sessionId: sourceSessionB,
      contactId: contactB,
      conversationId: conversationB,
      messageId: messageB,
    });

    const autoInvite = lastLine(sql(`
      set role service_role;
      select coalesce(
        public.fn_webchat_auto_invite_reserve(
          '${orgA}', '${messageB}', repeat('cd', 32), clock_timestamp() + interval '1 hour'
        ) ->> 'status',
        'NULL'
      );
    `));
    expect(autoInvite).toBe("NULL");

    const handoff = lastLine(sql(`
      set role service_role;
      select coalesce(
        public.fn_webchat_handoff_issue(
          '${orgA}', '${conversationB}', null, repeat('ef', 32), clock_timestamp() + interval '1 hour'
        )::text,
        'NULL'
      );
    `));
    expect(handoff).toBe("NULL");
    expect(sql(`
      select
        (select count(*) from public.webchat_auto_invites where organization_id in ('${orgA}','${orgB}')) || '|' ||
        (select count(*) from public.webchat_handoffs where organization_id in ('${orgA}','${orgB}'));
    `)).toBe("0|0");
  });

  it("convida somente conversas iniciadas após o opt-in, uma vez por contato", () => {
    const org = newOrg();
    const widgetId = randomUUID();
    const webchatSession = insertWebchat({
      org,
      publicId: widgetId,
      metadata: { webchat_auto_invite_on_first_contact: false },
    });
    const oldSourceSession = insertSourceChannel(org);
    const sourceSession = insertSourceChannel(org);
    const otherSourceSession = insertSourceChannel(org);
    const contactId = randomUUID();
    sql(`
      insert into public.contacts (id, organization_id, name, display_name, source)
      values ('${contactId}', '${org}', 'Cliente de teste', 'Cliente de teste', 'webchat-invite');
    `);

    const oldConversation = randomUUID();
    const oldMessage = randomUUID();
    insertSourceConversation({
      org,
      sessionId: oldSourceSession,
      contactId,
      conversationId: oldConversation,
      messageId: oldMessage,
      createdAt: "2020-01-01T00:00:00.000Z",
    });
    expect(reserve(org, oldMessage)).toBe("NULL");

    sql(`
      update public.channel_sessions
         set metadata = metadata || jsonb_build_object(
           'webchat_auto_invite_on_first_contact', true,
           'webchat_auto_invite_enabled_at', clock_timestamp()::text
         )
       where organization_id = '${org}' and id = '${webchatSession}';
    `);
    expect(reserve(org, oldMessage)).toBe("NULL");

    const conversation = randomUUID();
    const firstMessage = randomUUID();
    insertSourceConversation({ org, sessionId: sourceSession, contactId, conversationId: conversation, messageId: firstMessage });
    const firstReservation = lastLine(sql(`
      set role service_role;
      select public.fn_webchat_auto_invite_reserve(
        '${org}', '${firstMessage}', repeat('cd', 32), clock_timestamp() + interval '23 hours'
      ) ->> 'handoff_id';
    `));
    expect(firstReservation).toMatch(/^[0-9a-f-]{36}$/i);
    expect(reserve(org, firstMessage)).toBe("reserved");
    const repeatedReservation = lastLine(sql(`
      set role service_role;
      select public.fn_webchat_auto_invite_reserve(
        '${org}', '${firstMessage}', repeat('ef', 32), clock_timestamp() + interval '23 hours'
      ) ->> 'handoff_id';
    `));
    expect(repeatedReservation).toBe(firstReservation);

    const nextMessage = randomUUID();
    sql(`
      insert into public.messages (
        id, organization_id, conversation_id, channel_session_id, contact_id,
        type, direction, body
      ) values ('${nextMessage}', '${org}', '${conversation}', '${sourceSession}', '${contactId}',
        'text', 'inbound', 'Outra mensagem depois do convite');
    `);
    expect(reserve(org, nextMessage)).toBe("NULL");

    const otherConversation = randomUUID();
    const otherMessage = randomUUID();
    insertSourceConversation({
      org,
      sessionId: otherSourceSession,
      contactId,
      conversationId: otherConversation,
      messageId: otherMessage,
    });
    expect(reserve(org, otherMessage)).toBe("already_invited");

    sql(`
      update public.contacts
         set is_anonymized = true, anonymized_at = clock_timestamp()
       where organization_id = '${org}' and id = '${contactId}';
    `);
    expect(sql(`select count(*) from public.webchat_auto_invites where organization_id = '${org}' and contact_id = '${contactId}'`)).toBe("0");
    expect(sql(`select count(*) from public.webchat_handoffs where organization_id = '${org}' and contact_id = '${contactId}'`)).toBe("0");
  });
});
