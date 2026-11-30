import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { withControlPlaneBillingSchedulerLock } from "@/control-plane/src/admin-service-provider";
import { getControlPlaneBillingService } from "@/control-plane/src/billing-service-provider";
import { autorizaCron } from "@/lib/auth/cron-auth";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Private Vendor scheduler endpoint. Customer builds remove this route. */
export async function POST(req: NextRequest): Promise<Response> {
  if (env.CLIENTIX_RUNTIME_ROLE !== "vendor") {
    return NextResponse.json({ error: { code: "not_found" } }, { status: 404 });
  }
  if (!autorizaCron(req)) {
    return NextResponse.json({ error: { code: "unauthenticated" } }, { status: 401 });
  }

  try {
    const locked = await withControlPlaneBillingSchedulerLock(() =>
      getControlPlaneBillingService().runMaintenance(randomUUID()),
    );
    return NextResponse.json({ data: { status: locked.acquired ? "completed" : "skipped_locked" } });
  } catch {
    return NextResponse.json({ error: { code: "maintenance_failed" } }, { status: 500 });
  }
}
