import { describe, expect, it } from "vitest";

import {
  atualizarConfiguracaoConviteWebchat,
  WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY,
  WEBCHAT_AUTO_INVITE_ENABLED_KEY,
  webchatAutoInviteEnabled,
} from "@/lib/channels/webchat-auto-invite-config";

describe("configuração do convite inicial ao WebChat", () => {
  it("fica desligada por padrão e rejeita metadata inválida", () => {
    expect(webchatAutoInviteEnabled(null)).toBe(false);
    expect(webchatAutoInviteEnabled({})).toBe(false);
    expect(webchatAutoInviteEnabled({ [WEBCHAT_AUTO_INVITE_ENABLED_KEY]: "true" })).toBe(false);
    expect(webchatAutoInviteEnabled({ [WEBCHAT_AUTO_INVITE_ENABLED_KEY]: true })).toBe(true);
  });

  it("preserva outras configurações e carimba a ativação uma única vez", () => {
    const anterior = { titulo: "Atendimento", [WEBCHAT_AUTO_INVITE_ENABLED_KEY]: false };
    const ativada = atualizarConfiguracaoConviteWebchat(
      anterior,
      true,
      "2026-12-01T12:00:00.000Z",
    );
    const mantida = atualizarConfiguracaoConviteWebchat(
      ativada,
      true,
      "2026-12-01T13:00:00.000Z",
    );

    expect(anterior).toEqual({ titulo: "Atendimento", [WEBCHAT_AUTO_INVITE_ENABLED_KEY]: false });
    expect(ativada).toMatchObject({
      titulo: "Atendimento",
      [WEBCHAT_AUTO_INVITE_ENABLED_KEY]: true,
      [WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY]: "2026-12-01T12:00:00.000Z",
    });
    expect(mantida[WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY]).toBe("2026-12-01T12:00:00.000Z");
  });

  it("apaga o carimbo ao desligar e reinicia a elegibilidade ao reativar", () => {
    const desligada = atualizarConfiguracaoConviteWebchat(
      { [WEBCHAT_AUTO_INVITE_ENABLED_KEY]: true, [WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY]: "2026-12-01T12:00:00Z" },
      false,
      "2026-12-01T13:00:00Z",
    );
    const reativada = atualizarConfiguracaoConviteWebchat(
      desligada,
      true,
      "2026-12-02T09:00:00Z",
    );

    expect(desligada[WEBCHAT_AUTO_INVITE_ENABLED_KEY]).toBe(false);
    expect(desligada).not.toHaveProperty(WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY);
    expect(reativada[WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY]).toBe("2026-12-02T09:00:00Z");
  });

  it("corrige um carimbo inválido em vez de excluir todos os novos contatos", () => {
    const atualizada = atualizarConfiguracaoConviteWebchat(
      {
        [WEBCHAT_AUTO_INVITE_ENABLED_KEY]: true,
        [WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY]: "data-inválida",
      },
      true,
      "2026-12-01T13:00:00.000Z",
    );

    expect(atualizada[WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY]).toBe("2026-12-01T13:00:00.000Z");
  });
});
