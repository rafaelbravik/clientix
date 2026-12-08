import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { audit } from "@/lib/audit";
import { appDaMeta } from "@/lib/channels/meta/app";
import {
  buscarPerfilDoInstagram,
  INSTAGRAM_OAUTH_CALLBACK_PATH,
  inscreverWebhookDoInstagram,
  redirectUriDoInstagram,
  trocarCodigoDoInstagram,
} from "@/lib/channels/instagram/oauth";
import { NOME_DO_VINCULO_INSTAGRAM, vinculoInstagramConfere } from "@/lib/channels/instagram/state";
import { verificarEstado } from "@/lib/agenda/google/estado";
import { supportCallbackWriteAllowed } from "@/lib/impersonate/support";
import { checkChannelQuota } from "@/lib/tenant/plan-limits";
import { createAdminClient } from "@/lib/supabase/admin";
import { invalidateWebhookCacheBySessionId } from "@/lib/channels/webhook-session-cache";
import { cookieSecure } from "@/lib/supabase/cookie-secure";
import { encryptWebhookSecret } from "@/lib/webhooks/secrets";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function voltar(req: NextRequest, resultado: string): NextResponse {
  const destino = `/app/connections?aba=sociais&instagram_oauth=${encodeURIComponent(resultado)}`;
  const safe = destino.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const response = new NextResponse(
    `<!doctype html><html lang="pt-br"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Voltando…</title></head><body><p>Voltando para Conexões…</p><script>location.replace(${JSON.stringify(destino)})</script><noscript><a href="${safe}">Continuar</a></noscript></body></html>`,
    { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
  response.cookies.set(NOME_DO_VINCULO_INSTAGRAM, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: INSTAGRAM_OAUTH_CALLBACK_PATH,
    maxAge: 0,
  });
  return response;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const query = req.nextUrl.searchParams;
  const providerError = query.get("error");
  if (providerError) return voltar(req, "instagram_authorization_cancelled");

  let state: ReturnType<typeof verificarEstado> = null;
  try {
    state = verificarEstado(query.get("state"), { segredo: env.INTERNAL_SECRET, agora: new Date() });
  } catch {
    return voltar(req, "instagram_oauth_return_invalid");
  }
  if (!state) return voltar(req, "instagram_oauth_return_invalid");

  const binding = req.cookies.get(NOME_DO_VINCULO_INSTAGRAM)?.value;
  if (!vinculoInstagramConfere(binding, state.nonce, env.INTERNAL_SECRET)) {
    return voltar(req, "instagram_oauth_return_invalid");
  }
  if (!(await supportCallbackWriteAllowed(state.organizationId, state.userId, state.authSessionId))) {
    return voltar(req, "instagram_oauth_return_invalid");
  }

  const code = query.get("code");
  if (!code || code.length > 4096) return voltar(req, "instagram_oauth_code_missing");

  const admin = createAdminClient();
  await admin.from("instagram_oauth_nonces" as never).delete().lt("expira_em", new Date().toISOString());
  const { error: nonceError } = await admin.from("instagram_oauth_nonces" as never).insert({
    nonce: state.nonce,
    organization_id: state.organizationId,
    user_id: state.userId,
    expira_em: new Date(state.expiraEmMs).toISOString(),
  } as never);
  if (nonceError) return voltar(req, "instagram_oauth_return_invalid");

  const app = await appDaMeta();
  if (!app.instagramAppId || !app.instagramAppSecret || !app.instagramWebhookPathToken) {
    return voltar(req, "instagram_not_configured");
  }

  try {
    const redirectUri = redirectUriDoInstagram(req);
    const token = await trocarCodigoDoInstagram({
      appId: app.instagramAppId,
      instagramAppSecret: app.instagramAppSecret,
      redirectUri,
      code,
    });
    const profile = await buscarPerfilDoInstagram(token.access_token);
    const accountId = String(profile.user_id);
    if (token.user_id && token.user_id !== accountId) return voltar(req, "instagram_account_check_failed");

    const { data: conflict, error: conflictError } = await admin
      .from("channel_sessions")
      .select("id, organization_id")
      .eq("provider", "instagram")
      .eq("instagram_account_id", accountId)
      .is("archived_at", null)
      .maybeSingle();
    if (conflictError) return voltar(req, "instagram_account_check_failed");
    if (conflict && conflict.organization_id !== state.organizationId) {
      return voltar(req, "instagram_account_already_connected");
    }

    const quota = await checkChannelQuota(admin, state.organizationId, "instagram", {
      excludeChannelSessionId: conflict?.organization_id === state.organizationId ? conflict.id : undefined,
    });
    if (!quota.allowed) return voltar(req, "instagram_plan_limit");

    const [tokenEncrypted, appSecretEncrypted] = await Promise.all([
      encryptWebhookSecret(admin, token.access_token),
      encryptWebhookSecret(admin, app.instagramAppSecret),
    ]);
    if (!tokenEncrypted || !appSecretEncrypted) return voltar(req, "instagram_secret_storage_unavailable");

    const subscribed = await inscreverWebhookDoInstagram(token.access_token, accountId).catch(() => false);
    const expiresAt = new Date(Date.now() + token.expires_in * 1000).toISOString();
    const { data: existing } = conflict?.organization_id === state.organizationId
      ? await admin.from("channel_sessions").select("id, metadata").eq("id", conflict.id).maybeSingle()
      : { data: null };
    const oldMetadata = existing?.metadata && typeof existing.metadata === "object" && !Array.isArray(existing.metadata)
      ? existing.metadata as Record<string, unknown>
      : {};
    const fields = {
      instagram_account_id: accountId,
      instagram_username: profile.username ?? null,
      instagram_token_encrypted: `\\x${tokenEncrypted}`,
      instagram_token_expires_at: expiresAt,
      instagram_webhook_subscribed: subscribed,
      webhook_secret_encrypted: `\\x${appSecretEncrypted}`,
      display_name: profile.name || profile.username || "Instagram Direct",
      webhook_path_token: randomUUID(),
      metadata: { ...oldMetadata, instagram_auth_mode: "instagram_login" },
      status: "connected",
      status_reason: subscribed ? null : "webhook_subscription_pending",
      archived_at: null,
      updated_at: new Date().toISOString(),
    };

    let sessionId: string | null = null;
    if (conflict?.organization_id === state.organizationId) {
      const { error: updateError } = await admin
        .from("channel_sessions")
        .update(fields as never)
        .eq("id", conflict.id)
        .eq("organization_id", state.organizationId);
      if (updateError) return voltar(req, "instagram_connection_save_failed");
      sessionId = conflict.id;
      invalidateWebhookCacheBySessionId(conflict.id);
    } else {
      const { data: inserted, error: insertError } = await admin
        .from("channel_sessions")
        .insert({
          ...fields,
          organization_id: state.organizationId,
          provider: "instagram",
        } as never)
        .select("id")
        .single();
      if (insertError) return voltar(req, "instagram_connection_save_failed");
      sessionId = inserted?.id ?? null;
    }

    if (sessionId) {
      await audit({
        organizationId: state.organizationId,
        actorUserId: state.userId,
        action: "channel.connected",
        resourceType: "channel_session",
        resourceId: sessionId,
        metadata: {
          provider: "instagram",
          instagram_account_id: accountId,
          instagram_username: profile.username ?? null,
          webhook_subscribed: subscribed,
          requestId: randomUUID(),
        },
      });
    }
    return voltar(req, subscribed ? "connected" : "connected_webhook_pending");
  } catch {
    await audit({
      organizationId: state.organizationId,
      actorUserId: state.userId,
      action: "channel.connection_failed",
      resourceType: "channel_session",
      resourceId: null,
      metadata: { provider: "instagram", reason: "oauth_or_profile_exchange_failed" },
    });
    return voltar(req, "instagram_oauth_failed");
  }
}
