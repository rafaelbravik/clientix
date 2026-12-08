import { NextResponse, type NextRequest } from "next/server";

import { audit } from "@/lib/audit";
import { autorizaCron } from "@/lib/auth/cron-auth";
import { appDaMeta } from "@/lib/channels/meta/app";
import { inscreverWebhookDoInstagram, renovarTokenDoInstagram } from "@/lib/channels/instagram/oauth";
import { idsDeOrgsParadas } from "@/lib/organizacao/operante";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptWebhookSecret, encryptWebhookSecret } from "@/lib/webhooks/secrets";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const JANELA_DE_RENOVACAO_MS = 7 * 24 * 60 * 60 * 1000;
const TAMANHO_DA_PAGINA = 100;

type LinhaInstagram = {
  id: string;
  organization_id: string;
  instagram_account_id: string | null;
  instagram_token_encrypted: string | null;
  instagram_token_expires_at: string | null;
  instagram_webhook_subscribed: boolean;
  metadata: unknown;
  status_reason: string | null;
};

export async function manterContasInstagram(
  agora = new Date(),
): Promise<{ examinadas: number; renovadas: number; inscritas: number; pendentes: number; falhas: number; mutacoes: number }> {
  const resumo = { examinadas: 0, renovadas: 0, inscritas: 0, pendentes: 0, falhas: 0, mutacoes: 0 };
  const app = await appDaMeta();
  if (!app.instagramAppId || !app.instagramAppSecret) return resumo;

  const admin = createAdminClient();
  let paradas: Set<string>;
  try {
    paradas = new Set(await idsDeOrgsParadas(admin));
  } catch {
    // Sem conseguir confirmar quais empresas estão suspensas, o cron não pode
    // renovar tokens nem alterar inscrições de webhook nesta rodada.
    resumo.falhas++;
    return resumo;
  }

  const limite = agora.getTime() + JANELA_DE_RENOVACAO_MS;
  let cursorId: string | null = null;
  while (true) {
    let consulta = admin
      .from("channel_sessions")
      .select("id, organization_id, instagram_account_id, instagram_token_encrypted, instagram_token_expires_at, instagram_webhook_subscribed, metadata, status_reason" as never)
      .eq("provider", "instagram")
      .eq("status", "connected")
      .is("archived_at", null)
      .contains("metadata", { instagram_auth_mode: "instagram_login" })
      .order("id", { ascending: true })
      .limit(TAMANHO_DA_PAGINA);
    if (cursorId) consulta = consulta.gt("id", cursorId);
    const { data, error } = await consulta;
    if (error || !data) {
      resumo.falhas++;
      break;
    }
    if (data.length === 0) break;

    const linhas = data as unknown as LinhaInstagram[];
    for (const linha of linhas) {
      if (paradas.has(linha.organization_id)) continue;
      const metadata = linha.metadata && typeof linha.metadata === "object" && !Array.isArray(linha.metadata)
        ? linha.metadata as Record<string, unknown>
        : {};
      if (metadata.instagram_auth_mode !== "instagram_login") continue;
      if (!linha.instagram_account_id || !linha.instagram_token_encrypted) continue;
      const expira = linha.instagram_token_expires_at ? Date.parse(linha.instagram_token_expires_at) : NaN;
      const renovar = Number.isFinite(expira) && expira <= limite;
      const tentarWebhook = linha.instagram_webhook_subscribed !== true;
      if (!renovar && !tentarWebhook) continue;
      resumo.examinadas++;

      const cifraAtual = typeof linha.instagram_token_encrypted === "string"
        ? linha.instagram_token_encrypted
        : Buffer.from(linha.instagram_token_encrypted as unknown as Uint8Array).toString("hex");
      let token = await decryptWebhookSecret(admin, cifraAtual);
      if (!token) {
        resumo.falhas++;
        continue;
      }

      const atualizacao: Record<string, unknown> = {};
      let refreshFalhou = false;
      let renovacaoConcluida = false;
      let inscricaoConcluida = false;
      let inscricaoFalhou = false;
      if (renovar) {
        try {
          const renovado = await renovarTokenDoInstagram(token);
          const cifrado = await encryptWebhookSecret(admin, renovado.access_token);
          if (!cifrado) {
            resumo.falhas++;
            continue;
          }
          token = renovado.access_token;
          atualizacao.instagram_token_encrypted = `\\x${cifrado}`;
          atualizacao.instagram_token_expires_at = new Date(agora.getTime() + renovado.expires_in * 1000).toISOString();
          renovacaoConcluida = true;
        } catch {
          refreshFalhou = true;
        }
      }

      if (tentarWebhook) {
        const inscrito = await inscreverWebhookDoInstagram(token, linha.instagram_account_id).catch(() => false);
        if (inscrito) {
          atualizacao.instagram_webhook_subscribed = true;
          inscricaoConcluida = true;
        } else {
          inscricaoFalhou = true;
        }
      }
      const novoMotivo = refreshFalhou
        ? "instagram_token_refresh_failed"
        : inscricaoFalhou
          ? "instagram_webhook_subscription_pending"
          : (renovacaoConcluida || inscricaoConcluida)
            ? null
            : linha.status_reason;
      if (novoMotivo !== linha.status_reason) atualizacao.status_reason = novoMotivo;
      if (refreshFalhou) resumo.falhas++;
      if (inscricaoFalhou) resumo.pendentes++;

      if (Object.keys(atualizacao).length === 0) continue;
      atualizacao.updated_at = agora.toISOString();

      const { error: updateError } = await admin
        .from("channel_sessions")
        .update(atualizacao as never)
        .eq("id", linha.id)
        .eq("organization_id", linha.organization_id);
      if (updateError) {
        resumo.falhas++;
        continue;
      }
      resumo.mutacoes++;
      if (renovacaoConcluida) resumo.renovadas++;
      if (inscricaoConcluida) resumo.inscritas++;
    }
    if (linhas.length < TAMANHO_DA_PAGINA) break;
    cursorId = linhas[linhas.length - 1]?.id ?? null;
    if (!cursorId) break;
  }

  if (resumo.mutacoes > 0) {
    await audit({
      action: "channel.instagram.oauth_maintenance_run",
      metadata: { ...resumo },
    });
  }
  return resumo;
}

async function executar(req: NextRequest): Promise<Response> {
  if (!autorizaCron(req)) {
    return NextResponse.json({ error: { code: "unauthenticated", message: "cron secret inválido" } }, { status: 401 });
  }
  return NextResponse.json({ data: await manterContasInstagram() });
}

export async function GET(req: NextRequest): Promise<Response> {
  return executar(req);
}

export async function POST(req: NextRequest): Promise<Response> {
  return executar(req);
}
