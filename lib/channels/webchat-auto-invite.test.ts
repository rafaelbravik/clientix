import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: { SUPABASE_SERVICE_ROLE_KEY: "segredo-local-para-teste" } }));

import {
  criarChaveConviteAutomaticoWebchat,
  reservarConviteAutomaticoWebchat,
} from "@/lib/channels/webchat-auto-invite";

describe("chave e reserva do convite automático", () => {
  it("gera uma chave estável para a mesma mensagem e separa organizações", () => {
    const primeiro = criarChaveConviteAutomaticoWebchat("org-1", "msg-1");

    expect(criarChaveConviteAutomaticoWebchat("org-1", "msg-1")).toBe(primeiro);
    expect(criarChaveConviteAutomaticoWebchat("org-2", "msg-1")).not.toBe(primeiro);
    expect(criarChaveConviteAutomaticoWebchat("org-1", "msg-2")).not.toBe(primeiro);
  });

  it("manda ao RPC somente o hash e interpreta uma reserva válida", async () => {
    const rpc = vi.fn(async (_nome: string, _argumentos: Record<string, unknown>) => ({
      data: {
        status: "reserved",
        handoff_id: "handoff-1",
        source_conversation_id: "conversation-1",
        widget_public_id: "widget-1",
        expires_at: "2026-12-02T12:00:00.000Z",
      },
      error: null,
    }));
    const convite = await reservarConviteAutomaticoWebchat({ rpc } as never, "org-1", "msg-1");
    const argumentos = rpc.mock.calls[0]?.[1] as { p_token_hash?: string } | undefined;

    expect(convite).toEqual({
      handoffId: "handoff-1",
      sourceConversationId: "conversation-1",
      widgetPublicId: "widget-1",
      expiresAt: "2026-12-02T12:00:00.000Z",
    });
    expect(argumentos?.p_token_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(argumentos?.p_token_hash).toBe(
      createHash("sha256").update(criarChaveConviteAutomaticoWebchat("org-1", "msg-1")).digest("hex"),
    );
  });

  it("não chama o banco sem id da mensagem e falha sem vazar detalhes", async () => {
    const rpc = vi.fn(async (_nome: string, _argumentos: Record<string, unknown>) => ({ data: null, error: null }));
    expect(await reservarConviteAutomaticoWebchat({ rpc } as never, "org-1", null)).toBeNull();
    expect(rpc).not.toHaveBeenCalled();

    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "detalhe sensível" } } as never);
    await expect(reservarConviteAutomaticoWebchat({ rpc } as never, "org-1", "msg-1"))
      .rejects.toThrow("webchat_auto_invite_reserve_failed:XX000");
  });
});
