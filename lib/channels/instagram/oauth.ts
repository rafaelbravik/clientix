import { graphVersion } from "@/lib/graph-version";
import { origemLocalDosCabecalhos } from "@/lib/agenda/google/config";
import { basePublicaDaInstalacao } from "@/lib/webhooks/url-publica";

export const INSTAGRAM_OAUTH_CALLBACK_PATH = "/api/v1/channels/instagram/oauth/callback";
export const INSTAGRAM_OAUTH_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_messages",
  "instagram_business_manage_comments",
] as const;

/** O mesmo redirect URI é usado ao iniciar o consentimento e trocar o código. */
export function redirectUriDoInstagram(req: { headers: Headers; nextUrl: URL }): string {
  const base = origemLocalDosCabecalhos(req.headers) ?? basePublicaDaInstalacao(req);
  return `${base.replace(/\/+$/, "")}${INSTAGRAM_OAUTH_CALLBACK_PATH}`;
}

export function instagramGraphBaseUrl(): string {
  return `https://graph.instagram.com/${graphVersion()}`;
}

export function montarUrlDeLoginDoInstagram(input: {
  appId: string;
  redirectUri: string;
  state: string;
}): string {
  const appId = input.appId.trim();
  const redirectUri = input.redirectUri.trim();
  const state = input.state.trim();
  if (!/^\d{5,32}$/.test(appId)) throw new Error("instagram_app_id_invalid");
  if (!redirectUri || !state) throw new Error("instagram_oauth_parameters_missing");

  const query = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: INSTAGRAM_OAUTH_SCOPES.join(","),
    state,
  });
  return `https://www.instagram.com/oauth/authorize?${query.toString()}`;
}

export interface InstagramAccessToken {
  access_token: string;
  expires_in: number;
  user_id?: string;
}

export interface InstagramAccountProfile {
  user_id: string;
  username?: string;
  name?: string;
  account_type?: string;
}

function objetoDaRespostaInstagram<T>(body: unknown): T {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("instagram_api_response_invalid");
  }
  const registro = body as Record<string, unknown>;
  const dados = registro.data;
  if (Array.isArray(dados)) {
    const primeiro = dados[0];
    if (!primeiro || typeof primeiro !== "object" || Array.isArray(primeiro)) {
      throw new Error("instagram_api_response_invalid");
    }
    return primeiro as T;
  }
  return body as T;
}

type InstagramApiError = { error_message?: string; error?: { message?: string; code?: number } };

async function jsonDaMeta<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => ({}));
  const value = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const erro = value.error && typeof value.error === "object" ? (value.error as InstagramApiError["error"]) : null;
  if (!response.ok || erro || typeof value.error_message === "string") {
    throw new Error(erro?.message || (typeof value.error_message === "string" ? value.error_message : `instagram_api_http_${response.status}`));
  }
  return body as T;
}

export async function trocarCodigoDoInstagram(input: {
  appId: string;
  instagramAppSecret: string;
  redirectUri: string;
  code: string;
}): Promise<InstagramAccessToken> {
  const form = new URLSearchParams({
    client_id: input.appId,
    client_secret: input.instagramAppSecret,
    grant_type: "authorization_code",
    redirect_uri: input.redirectUri,
    code: input.code,
  });
  const response = await fetch("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  const short = objetoDaRespostaInstagram<{ access_token?: string; user_id?: string | number }>(
    await jsonDaMeta<unknown>(response),
  );
  if (!short.access_token || !short.user_id) throw new Error("instagram_oauth_token_response_invalid");

  // A referência do Instagram documenta os endpoints de troca/refresh sem
  // versão no path (diferente de /me e /subscribed_apps).
  const url = new URL("https://graph.instagram.com/access_token");
  const exchange = new URLSearchParams({
    grant_type: "ig_exchange_token",
    client_secret: input.instagramAppSecret,
  }).toString();
  const long = await jsonDaMeta<{ access_token?: string; expires_in?: number }>(
    await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        Authorization: `Bearer ${short.access_token}`,
      },
      body: exchange,
      signal: AbortSignal.timeout(20_000),
    }),
  );
  if (!long.access_token || !Number.isFinite(long.expires_in) || !long.expires_in) {
    throw new Error("instagram_long_lived_token_response_invalid");
  }
  return { access_token: long.access_token, expires_in: long.expires_in, user_id: String(short.user_id) };
}

export async function buscarPerfilDoInstagram(token: string): Promise<InstagramAccountProfile> {
  const url = new URL(`${instagramGraphBaseUrl()}/me`);
  url.search = new URLSearchParams({
    fields: "user_id,username",
  }).toString();
  const profile = objetoDaRespostaInstagram<InstagramAccountProfile>(await jsonDaMeta<unknown>(await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  })));
  if (!profile.user_id || !profile.username) throw new Error("instagram_professional_profile_missing");
  if (profile.account_type && !["BUSINESS", "MEDIA_CREATOR"].includes(profile.account_type.toUpperCase())) {
    throw new Error("instagram_account_must_be_professional");
  }
  return profile;
}

export async function inscreverWebhookDoInstagram(token: string, accountId: string): Promise<boolean> {
  const url = new URL(`${instagramGraphBaseUrl()}/${encodeURIComponent(accountId)}/subscribed_apps`);
  url.searchParams.set("subscribed_fields", "messages,comments");
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({})) as { success?: boolean; error?: unknown };
  return response.ok && body.success === true && !body.error;
}

export async function renovarTokenDoInstagram(token: string): Promise<InstagramAccessToken> {
  const url = new URL("https://graph.instagram.com/refresh_access_token");
  url.searchParams.set("grant_type", "ig_refresh_token");
  const body = await jsonDaMeta<{ access_token?: string; expires_in?: number }>(
    await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    }),
  );
  if (!body.access_token || !Number.isFinite(body.expires_in) || !body.expires_in) {
    throw new Error("instagram_refresh_response_invalid");
  }
  return { access_token: body.access_token, expires_in: body.expires_in };
}
