import { describe, expect, it, vi } from "vitest";

const { marcarConversa, aplicarEfeitos } = vi.hoisted(() => ({
  marcarConversa: vi.fn(),
  aplicarEfeitos: vi.fn(),
}));

vi.mock("../marcar-conversa", () => ({ marcarConversaComMensagem: marcarConversa }));
vi.mock("../pos-entrada", () => ({ aplicarEfeitosPosEntrada: aplicarEfeitos }));

import { ingestTelegramUserInbound } from "./ingest";

function adminMock(options: {
  existingContactId?: string;
  existingConversationId?: string;
  existingConversationStatus?: string;
} = {}) {
  const inserts: Array<{ table: string; row: Record<string, unknown> }> = [];
  const filters: Array<{ table: string; method: string; column: string }> = [];
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const conversationId = options.existingConversationId ?? "conversation-test";
  type Row = { id: string; status?: string };
  type Query = {
    select: (columns?: string) => Query;
    eq: (column: string, value: unknown) => Query;
    is: (column: string, value: unknown) => Query;
    order: (column: string, options?: unknown) => Query;
    limit: (count: number) => Query;
    insert: (row: Record<string, unknown>) => Query;
    update: (row: Record<string, unknown>) => Query;
    single: () => Promise<{ data: Row; error: null }>;
    maybeSingle: () => Promise<{ data: Row | null; error: null }>;
  };
  const admin = {
    from(table: string) {
      let inserted = false;
      const query: Query = {
        select: vi.fn(() => query),
        eq: vi.fn(() => query),
        is: vi.fn((column: string) => {
          filters.push({ table, method: "is", column });
          return query;
        }),
        order: vi.fn(() => query),
        limit: vi.fn(() => query),
        insert: vi.fn((row) => {
          inserted = true;
          inserts.push({ table, row });
          return query;
        }),
        update: vi.fn(() => query),
        single: vi.fn(async () => ({
          data: { id: table === "contacts" ? "contact-test" : conversationId },
          error: null,
        })),
        maybeSingle: vi.fn(async () => {
          if (inserted) return { data: { id: "message-test" }, error: null };
          if (table === "contacts" && options.existingContactId) {
            return { data: { id: options.existingContactId }, error: null };
          }
          if (table === "conversations" && options.existingConversationId) {
            return {
              data: {
                id: options.existingConversationId,
                status: options.existingConversationStatus,
              },
              error: null,
            };
          }
          return { data: null, error: null };
        }),
      };
      return query;
    },
    rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      return {
        data: {
          organization_id: args.p_org,
          contact_id: args.p_contact,
          conversation_id: conversationId,
          service_revision: 1,
          demanda_id: null,
          demanda_revision: null,
          status: "open",
          demanda_fechada_em: null,
          service_started_at: new Date().toISOString(),
        },
        error: null,
      };
    }),
  };
  return { admin, inserts, filters, rpcCalls };
}

describe("ingestTelegramUserInbound", () => {
  it("usa o tipo de contato e os campos aceitos pelo esquema de contacts", async () => {
    const { admin, inserts, rpcCalls } = adminMock();

    const result = await ingestTelegramUserInbound(admin as never, {
      organizationId: "00000000-0000-4000-8000-000000000001",
      channelSessionId: "00000000-0000-4000-8000-000000000002",
      payload: {
        message_id: "message-test",
        date: 1_795_680_000,
        is_private: true,
        from: { id: "telegram-user-test", first_name: "Contato", phone: null },
        peer_id: "telegram-user-test",
        text: "mensagem de teste",
      },
    });

    const contactInsert = inserts.find((insert) => insert.table === "contacts")?.row;
    expect(result.status).toBe("ingested");
    expect(contactInsert).toHaveProperty("kind", "person");
    expect(contactInsert).toHaveProperty("phone_number", null);
    expect(contactInsert).not.toHaveProperty("phone");
    expect(rpcCalls.map((call) => call.fn)).toContain("fn_service_begin");
  });

  it("reutiliza e reabre a conversa encerrada do mesmo contato e sessão", async () => {
    const { admin, inserts, filters, rpcCalls } = adminMock({
      existingContactId: "contact-test",
      existingConversationId: "closed-conversation",
      existingConversationStatus: "closed",
    });

    const result = await ingestTelegramUserInbound(admin as never, {
      organizationId: "00000000-0000-4000-8000-000000000001",
      channelSessionId: "00000000-0000-4000-8000-000000000002",
      payload: {
        message_id: "message-after-close",
        date: 1_795_680_000,
        is_private: true,
        from: { id: "telegram-user-test", first_name: "Contato" },
        peer_id: "telegram-user-test",
        text: "mensagem depois do encerramento",
      },
    });

    const messageInsert = inserts.find((insert) => insert.table === "messages")?.row;
    expect(result).toMatchObject({ status: "ingested", conversationId: "closed-conversation" });
    expect(inserts.some((insert) => insert.table === "conversations")).toBe(false);
    expect(messageInsert).toHaveProperty("conversation_id", "closed-conversation");
    expect(
      filters.some((filter) => filter.table === "conversations" && filter.column === "service_closed_at"),
    ).toBe(false);
    expect(rpcCalls).toContainEqual({
      fn: "fn_service_begin",
      args: {
        p_org: "00000000-0000-4000-8000-000000000001",
        p_contact: "contact-test",
        p_session: "00000000-0000-4000-8000-000000000002",
      },
    });
  });
});
