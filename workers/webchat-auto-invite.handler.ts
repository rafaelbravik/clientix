import { randomUUID } from "node:crypto";

import { sendMessageHandler } from "@/app/api/v1/messages/_handler";
import { audit } from "@/lib/audit";
import type { EventHandler, HandlerResult } from "@/lib/event-log/dispatcher";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  criarChaveConviteAutomaticoWebchat,
  reservarConviteAutomaticoWebchat,
} from "@/lib/channels/webchat-auto-invite";

export const WEBCHAT_AUTO_INVITE_HANDLER_KEY = "webchat-auto-invite.v1";

const LINK_TTL_TEXTO = "Este link pessoal pode ser usado uma vez e expira em 24 horas.";

export const webchatAutoInviteHandler: EventHandler = {
  key: WEBCHAT_AUTO_INVITE_HANDLER_KEY,
  naOrgParada: "pula",
  events: ["message.received"],
  async handle(row): Promise<HandlerResult> {
    if (row.entity_kind !== "message" || !row.entity_id) {
      return { consumer_key: WEBCHAT_AUTO_INVITE_HANDLER_KEY, status: "skipped", detail: "not_message" };
    }

    const admin = createAdminClient();
    const convite = await reservarConviteAutomaticoWebchat(admin, row.organization_id, row.entity_id);
    if (!convite) {
      return { consumer_key: WEBCHAT_AUTO_INVITE_HANDLER_KEY, status: "skipped", detail: "not_eligible" };
    }

    const { data: existingMessage, error: lookupError } = await admin
      .from("messages")
      .select("id, status")
      .eq("organization_id", row.organization_id)
      .eq("id", convite.handoffId)
      .maybeSingle();
    if (lookupError) throw new Error("webchat_auto_invite_message_lookup_failed");
    if (existingMessage) {
      const status = String((existingMessage as { status?: string }).status ?? "unknown");
      if (status === "failed") {
        logger.error("webchat auto invite: envio terminou em falha", {
          organization_id: row.organization_id,
          source_message_id: row.entity_id,
          outbound_message_id: convite.handoffId,
        });
        return {
          consumer_key: WEBCHAT_AUTO_INVITE_HANDLER_KEY,
          status: "skipped",
          detail: "delivery_failed_visible_in_inbox",
        };
      }
      return {
        consumer_key: WEBCHAT_AUTO_INVITE_HANDLER_KEY,
        status: "ok",
        detail: `existing_${status}`,
      };
    }

    const url = new URL(`/chat/embed/${convite.widgetPublicId}`, env.NEXT_PUBLIC_APP_URL);
    const rawKey = criarChaveConviteAutomaticoWebchat(row.organization_id, row.entity_id);
    url.hash = new URLSearchParams({ handoff: rawKey }).toString();
    const body = `Olá! Para continuar o atendimento pelo nosso WebChat, acesse este link:\n${url.toString()}\n${LINK_TTL_TEXTO}`;

    const message = await sendMessageHandler(
      admin,
      {
        organization_id: row.organization_id,
        actor: { type: "webhook_source", id: `webchat-auto-invite:${convite.handoffId}` },
        internalMessageId: convite.handoffId,
        requestId: row.id || randomUUID(),
      },
      {
        conversation_id: convite.sourceConversationId,
        type: "text",
        body,
        metadata: { webchat_auto_invite: true, webchat_handoff_id: convite.handoffId },
      },
    );

    if (message.status === "failed") {
      logger.error("webchat auto invite: canal recusou o envio", {
        organization_id: row.organization_id,
        source_message_id: row.entity_id,
        outbound_message_id: convite.handoffId,
      });
      return {
        consumer_key: WEBCHAT_AUTO_INVITE_HANDLER_KEY,
        status: "skipped",
        detail: "delivery_failed_visible_in_inbox",
      };
    }

    await audit({
      organizationId: row.organization_id,
      action: "conversation.webchat_handoff_created",
      resourceType: "webchat_handoff",
      resourceId: convite.handoffId,
      requestId: row.id,
      metadata: {
        source_conversation_id: convite.sourceConversationId,
        source_message_id: row.entity_id,
        expires_at: convite.expiresAt,
        automatic: true,
      },
    });

    return {
      consumer_key: WEBCHAT_AUTO_INVITE_HANDLER_KEY,
      status: "ok",
      detail: message.status,
    };
  },
};
