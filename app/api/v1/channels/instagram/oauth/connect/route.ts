import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite, authenticatedSessionId } from "@/lib/impersonate/support";
import { appDaMeta } from "@/lib/channels/meta/app";
import {
  INSTAGRAM_OAUTH_CALLBACK_PATH,
  montarUrlDeLoginDoInstagram,
  redirectUriDoInstagram,
} from "@/lib/channels/instagram/oauth";
import { NOME_DO_VINCULO_INSTAGRAM, VALIDADE_DO_VINCULO_INSTAGRAM_S, assinarVinculoInstagram } from "@/lib/channels/instagram/state";
import { emitirEstado } from "@/lib/agenda/google/estado";
import { cookieSecure } from "@/lib/supabase/cookie-secure";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

function voltarComErro(req: NextRequest, codigo: string): NextResponse {
  const destino = new URL(`/app/connections?aba=sociais&instagram_oauth=${encodeURIComponent(codigo)}`, req.nextUrl.origin);
  return NextResponse.redirect(destino);
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = req.headers.get("x-request-id") ?? undefined;
  const authz = await requireRole("admin", { requestId, resource: "channels_instagram" });
  if (!authz.ok) return authz.response;

  const app = await appDaMeta();
  if (!app.instagramAppId || !app.instagramAppSecret || !app.instagramWebhookPathToken) {
    return voltarComErro(req, "instagram_not_configured");
  }

  const nonce = randomBytes(16).toString("base64url");
  let state: string;
  try {
    state = emitirEstado(
      {
        organizationId: authz.org.orgId,
        userId: authz.user.id,
        authSessionId: await authenticatedSessionId(),
      },
      { segredo: env.INTERNAL_SECRET, agora: new Date(), nonce },
    );
  } catch {
    return voltarComErro(req, "instagram_oauth_state_unavailable");
  }

  const redirectUri = redirectUriDoInstagram(req);
  let destino: string;
  try {
    destino = montarUrlDeLoginDoInstagram({
      appId: app.instagramAppId,
      redirectUri,
      state,
    });
  } catch {
    return voltarComErro(req, "instagram_not_configured");
  }

  const response = NextResponse.redirect(destino);
  response.cookies.set(
    NOME_DO_VINCULO_INSTAGRAM,
    assinarVinculoInstagram(nonce, env.INTERNAL_SECRET),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: cookieSecure(),
      path: INSTAGRAM_OAUTH_CALLBACK_PATH,
      maxAge: VALIDADE_DO_VINCULO_INSTAGRAM_S,
    },
  );
  return response;
}
