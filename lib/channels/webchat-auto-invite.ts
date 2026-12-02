import { createHmac, createHash } from "node:crypto";

import { env } from "@/lib/env";
import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

export interface ConviteWebchatReservado {
  handoffId: string;
  sourceConversationId: string;
  widgetPublicId: string;
  expiresAt: string;
}
/** Chave determinística; o banco guarda somente o SHA-256 dessa chave. */
export function criarChaveConviteAutomaticoWebchat(
  organizationId: string,
  sourceMessageId: string,
): string {
  return createHmac("sha256", env.SUPABASE_SERVICE_ROLE_KEY)
    .update(`clientix:webchat-auto-invite:v1:${organizationId}:${sourceMessageId}`)
    .digest("base64url");
}

/**
 * A chave fica estável para a mesma mensagem: se o event_log repetir a entrega,
 * o banco devolve o mesmo handoff e o mesmo link. Ela nunca é persistida em
 * claro; o RPC recebe apenas seu SHA-256.
 */
export async function reservarConviteAutomaticoWebchat(
  admin: Admin,
  organizationId: string,
  sourceMessageId: string | null,
): Promise<ConviteWebchatReservado | null> {
  if (!sourceMessageId) return null;

  const rawKey = criarChaveConviteAutomaticoWebchat(organizationId, sourceMessageId);
  const tokenHash = createHash("sha256").update(rawKey).digest("hex");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await admin.rpc("fn_webchat_auto_invite_reserve" as never, {
    p_organization_id: organizationId,
    p_source_message_id: sourceMessageId,
    p_token_hash: tokenHash,
    p_expires_at: expiresAt,
  } as never);
  if (error) throw new Error(`webchat_auto_invite_reserve_failed:${error.code ?? "unknown"}`);

  const result = data as {
    status?: string;
    handoff_id?: string;
    source_conversation_id?: string;
    widget_public_id?: string;
    expires_at?: string;
  } | null;
  if (
    result?.status !== "reserved" ||
    typeof result.handoff_id !== "string" ||
    typeof result.source_conversation_id !== "string" ||
    typeof result.widget_public_id !== "string" ||
    typeof result.expires_at !== "string"
  ) {
    return null;
  }

  return {
    handoffId: result.handoff_id,
    sourceConversationId: result.source_conversation_id,
    widgetPublicId: result.widget_public_id,
    expiresAt: result.expires_at,
  };
}
