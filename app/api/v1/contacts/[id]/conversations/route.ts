import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";

import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.string().uuid() });

/**
 * GET /api/v1/contacts/:id/conversations
 * Lista conversas individuais visíveis ao usuário para o mesmo contato.
 * A RLS decide quais atendimentos o membro pode consultar.
 */
export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = randomUUID();
  const params = paramsSchema.safeParse(await ctx.params);
  if (!params.success) {
    return fail("validation_failed", "Contato inválido.", 422, {
      requestId,
      details: params.error.flatten(),
    });
  }

  const authz = await requireRole("viewer", { requestId, resource: "contacts" });
  if (!authz.ok) return authz.response;

  const db = await createClient();
  const { data: contact, error: contactError } = await db
    .from("contacts")
    .select("id, is_anonymized")
    .eq("id", params.data.id)
    .eq("organization_id", authz.org.orgId)
    .maybeSingle();
  if (contactError) return fail("internal_error", "Não foi possível verificar o contato.", 500, { requestId });
  if (!contact) return fail("not_found", "Contato não encontrado.", 404, { requestId });
  if (contact.is_anonymized) return ok([], { requestId });

  const { data: conversations, error } = await db
    .from("conversations")
    .select(
      "id, channel, status, last_message_at, last_message_preview, created_at, channel_sessions:channel_session_id(provider, display_name, phone_number, social_platform:metadata->>social_platform)",
    )
    .eq("organization_id", authz.org.orgId)
    .eq("contact_id", contact.id)
    .eq("is_group", false)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) return fail("internal_error", "Não foi possível carregar o histórico de atendimentos.", 500, { requestId });
  return ok(conversations ?? [], { requestId });
}
