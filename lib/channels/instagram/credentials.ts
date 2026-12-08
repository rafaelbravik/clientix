import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptWebhookSecret } from "@/lib/webhooks/secrets";
import { instagramGraphBaseUrl } from "./oauth";

export interface InstagramCredentials {
  channelSessionId: string;
  accountId: string;
  username: string | null;
  token: string;
  apiBaseUrl?: string;
  tokenExpiresAt: string | null;
  webhookSubscribed: boolean;
}

export async function resolveInstagramCreds(
  db: SupabaseClient,
  opts: { organizationId: string; accountId: string },
): Promise<InstagramCredentials | null> {
  const { data, error } = await db
    .from("channel_sessions")
    .select("id, instagram_account_id, instagram_username, instagram_token_encrypted, instagram_token_expires_at, instagram_webhook_subscribed, metadata")
    .eq("organization_id", opts.organizationId)
    .eq("instagram_account_id", opts.accountId)
    .eq("provider", "instagram")
    .is("archived_at", null)
    .maybeSingle();

  if (error || !data || !data.instagram_token_encrypted) {
    return null;
  }

  const rawEnc = data.instagram_token_encrypted;
  const hex = typeof rawEnc === "string" ? rawEnc : Buffer.from(rawEnc as Uint8Array).toString("hex");
  const token = await decryptWebhookSecret(db, hex);

  if (!token) return null;

  const metadata = data.metadata && typeof data.metadata === "object" && !Array.isArray(data.metadata)
    ? data.metadata as Record<string, unknown>
    : {};
  const loginDoInstagram = metadata.instagram_auth_mode === "instagram_login";

  return {
    channelSessionId: data.id,
    accountId: data.instagram_account_id,
    username: data.instagram_username,
    token,
    ...(loginDoInstagram ? { apiBaseUrl: instagramGraphBaseUrl() } : {}),
    tokenExpiresAt: (data as { instagram_token_expires_at?: string | null }).instagram_token_expires_at ?? null,
    webhookSubscribed: (data as { instagram_webhook_subscribed?: boolean }).instagram_webhook_subscribed === true,
  };
}
