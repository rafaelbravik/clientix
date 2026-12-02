import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EventRow } from "@/lib/event-log/dispatcher";

const mocks = vi.hoisted(() => ({
  env: { NEXT_PUBLIC_APP_URL: "https://clientix.example.test" },
  createAdminClient: vi.fn(),
  sendMessageHandler: vi.fn(),
  audit: vi.fn(async () => {}),
  reservarConviteAutomaticoWebchat: vi.fn<
    () => Promise<{
      handoffId: string;
      sourceConversationId: string;
      widgetPublicId: string;
      expiresAt: string;
    } | null>
  >(async () => null),
  criarChaveConviteAutomaticoWebchat: vi.fn(() => "chave-de-uso-unico"),
  loggerError: vi.fn(),
  loggerInfo: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: mocks.env }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock("@/app/api/v1/messages/_handler", () => ({ sendMessageHandler: mocks.sendMessageHandler }));
vi.mock("@/lib/audit", () => ({ audit: mocks.audit }));
vi.mock("@/lib/logger", () => ({
  logger: { error: mocks.loggerError, info: mocks.loggerInfo, warn: vi.fn() },
}));
vi.mock("@/lib/channels/webchat-auto-invite", () => ({
  reservarConviteAutomaticoWebchat: mocks.reservarConviteAutomaticoWebchat,
  criarChaveConviteAutomaticoWebchat: mocks.criarChaveConviteAutomaticoWebchat,
}));

import { webchatAutoInviteHandler } from "@/workers/webchat-auto-invite.handler";

const linha = {
  id: "event-1",
  organization_id: "org-1",
  event_type: "message.received",
  entity_kind: "message",
  entity_id: "message-1",
  payload: {},
  metadata: {},
  consumed_by: [],
  attempts: 0,
  created_at: "2026-12-01T12:00:00.000Z",
} satisfies EventRow;

let mensagemExistente: { id: string; status: string } | null = null;
const consulta = {
  select: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
};
const admin = { from: vi.fn(() => consulta) };

describe("envio do convite inicial ao WebChat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mensagemExistente = null;
    consulta.select.mockReturnValue(consulta);
    consulta.eq.mockReturnValue(consulta);
    consulta.maybeSingle.mockImplementation(async () => ({ data: mensagemExistente, error: null }));
    mocks.createAdminClient.mockReturnValue(admin);
    mocks.reservarConviteAutomaticoWebchat.mockResolvedValue({
      handoffId: "handoff-1",
      sourceConversationId: "conversation-1",
      widgetPublicId: "widget-1",
      expiresAt: "2026-12-02T12:00:00.000Z",
    });
    mocks.sendMessageHandler.mockResolvedValue({ id: "handoff-1", status: "sent" });
  });

  it("não envia nada sem reserva elegível", async () => {
    mocks.reservarConviteAutomaticoWebchat.mockResolvedValue(null);

    const result = await webchatAutoInviteHandler.handle(linha);

    expect(result).toMatchObject({ status: "skipped", detail: "not_eligible" });
    expect(mocks.sendMessageHandler).not.toHaveBeenCalled();
  });

  it("envia o link uma vez pelo canal original e usa o fragmento da URL", async () => {
    const result = await webchatAutoInviteHandler.handle(linha);
    const envio = mocks.sendMessageHandler.mock.calls[0]?.[2] as {
      body: string;
      conversation_id: string;
      metadata: Record<string, unknown>;
    };

    expect(result).toMatchObject({ status: "ok", detail: "sent" });
    expect(mocks.sendMessageHandler).toHaveBeenCalledWith(
      admin,
      expect.objectContaining({
        organization_id: "org-1",
        internalMessageId: "handoff-1",
        actor: { type: "webhook_source", id: "webchat-auto-invite:handoff-1" },
      }),
      expect.objectContaining({ conversation_id: "conversation-1", type: "text" }),
    );
    expect(envio.body).toContain("https://clientix.example.test/chat/embed/widget-1#handoff=chave-de-uso-unico");
    expect(envio.body).toContain("expira em 24 horas");
    expect(envio.body).not.toContain("?handoff=");
    expect(envio.metadata).toEqual({ webchat_auto_invite: true, webchat_handoff_id: "handoff-1" });
    expect(mocks.audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "conversation.webchat_handoff_created", resourceId: "handoff-1" }),
    );
  });

  it("não tenta enviar de novo se a mensagem idempotente já existe", async () => {
    mensagemExistente = { id: "handoff-1", status: "delivered" };

    const result = await webchatAutoInviteHandler.handle(linha);

    expect(result).toMatchObject({ status: "ok", detail: "existing_delivered" });
    expect(mocks.sendMessageHandler).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("deixa falha terminal visível no Inbox sem repetir nem criar link novo", async () => {
    mocks.sendMessageHandler.mockResolvedValue({ id: "handoff-1", status: "failed" });

    const result = await webchatAutoInviteHandler.handle(linha);

    expect(result).toMatchObject({ status: "skipped", detail: "delivery_failed_visible_in_inbox" });
    expect(mocks.audit).not.toHaveBeenCalled();
    expect(mocks.loggerError).toHaveBeenCalled();
  });
});
