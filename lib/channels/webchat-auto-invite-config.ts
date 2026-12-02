/** Chaves server-side da configuração tenant-aware de convite inicial do WebChat. */
export const WEBCHAT_AUTO_INVITE_ENABLED_KEY = "webchat_auto_invite_on_first_contact";
export const WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY = "webchat_auto_invite_enabled_at";

export function webchatAutoInviteEnabled(metadata: unknown): boolean {
  return (
    typeof metadata === "object" &&
    metadata !== null &&
    !Array.isArray(metadata) &&
    (metadata as Record<string, unknown>)[WEBCHAT_AUTO_INVITE_ENABLED_KEY] === true
  );
}

/**
 * Retorna metadata preservando chaves não relacionadas. Reativar começa uma
 * nova janela de elegibilidade; desligar remove o carimbo anterior para que
 * conversas já existentes nunca recebam convites retroativos.
 */
export function atualizarConfiguracaoConviteWebchat(
  metadata: unknown,
  enabled: boolean,
  enabledAt: string,
): Record<string, unknown> {
  const atual =
    typeof metadata === "object" && metadata !== null && !Array.isArray(metadata)
      ? { ...(metadata as Record<string, unknown>) }
      : {};
  const jaEstavaAtivo = atual[WEBCHAT_AUTO_INVITE_ENABLED_KEY] === true;
  atual[WEBCHAT_AUTO_INVITE_ENABLED_KEY] = enabled;

  if (enabled) {
    const carimboAtual = atual[WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY];
    if (
      !jaEstavaAtivo ||
      typeof carimboAtual !== "string" ||
      !Number.isFinite(Date.parse(carimboAtual))
    ) {
      atual[WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY] = enabledAt;
    }
  } else {
    delete atual[WEBCHAT_AUTO_INVITE_ENABLED_AT_KEY];
  }

  return atual;
}
