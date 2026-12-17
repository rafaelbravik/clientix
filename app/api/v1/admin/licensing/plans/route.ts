import { randomUUID } from "node:crypto";
import { z } from "zod";
import { fail, ok } from "@/lib/api/wrappers";
import {
  falhaDaEscritaDePlatformAdmin,
  requirePlatformAdmin,
  requirePlatformAdminEscrita,
} from "@/lib/auth/requirePlatformAdmin";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { getControlPlaneAdminService } from "@/control-plane/src/admin-service-provider";
import { hasSameOrigin, readJsonBodyLimited } from "@/control-plane/src/http-input";

const updateSchema = z
  .object({
    plan: z.enum(["standard", "pro", "enterprise"]),
    annual_price_cents: z.number().int().min(0).max(100_000_000_000).nullable(),
    max_tenants_limit: z.number().int().min(1).max(1_000_000).nullable(),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.plan === "enterprise" && input.max_tenants_limit !== null) {
      context.addIssue({
        code: "custom",
        path: ["max_tenants_limit"],
        message: "White Label must have unlimited tenant capacity.",
      });
    }
    if (input.plan !== "enterprise" && input.max_tenants_limit === null) {
      context.addIssue({
        code: "custom",
        path: ["max_tenants_limit"],
        message: "Reseller plans require a finite tenant capacity.",
      });
    }
    if (input.plan !== "enterprise" && input.annual_price_cents === null) {
      context.addIssue({
        code: "custom",
        path: ["annual_price_cents"],
        message: "Revenda Start and Revenda Pro require a reference price.",
      });
    }
  });

export async function GET() {
  const requestId = randomUUID();
  try {
    await requirePlatformAdmin();
  } catch {
    return fail("forbidden", "License Server administrator required.", 403, { requestId });
  }
  try {
    const plans = await getControlPlaneAdminService().listResellerPlanCatalog();
    return ok(plans, { requestId, headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("database_error", "Reseller plan catalog could not be loaded.", 500, {
      requestId,
    });
  }
}

export async function PATCH(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request))
    return fail("forbidden", "Same-origin request required.", 403, { requestId });

  let admin;
  try {
    admin = await requirePlatformAdminEscrita();
  } catch (error) {
    return falhaDaEscritaDePlatformAdmin(error, requestId);
  }
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  let body: unknown;
  try {
    body = await readJsonBodyLimited(request, 8_192);
  } catch {
    return fail("invalid_request", "Invalid reseller plan input.", 400, { requestId });
  }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success)
    return fail("validation_failed", "Invalid reseller plan input.", 400, {
      requestId,
      details: parsed.error.flatten(),
    });

  try {
    const plan = await getControlPlaneAdminService().updateResellerPlanCatalog({
      ...parsed.data,
      actor: admin.user.id,
      request_id: requestId,
    });
    return ok(plan, { requestId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Reseller plan could not be saved.";
    return fail("invalid_request", message, 400, { requestId });
  }
}
