#!/usr/bin/env node

const endpoint = process.env.VENDOR_BILLING_SCHEDULER_URL ||
  "http://app:3000/api/v1/cron/vendor-billing-maintenance";
const token = process.env.INTERNAL_CRON_SECRET || process.env.INTERNAL_SECRET || "";
const intervalMs = Number(process.env.CONTROL_PLANE_BILLING_SCHEDULER_INTERVAL_MS || 900_000);

if (!token) throw new Error("Vendor billing scheduler requires an internal cron secret.");
if (!Number.isSafeInteger(intervalMs) || intervalMs < 60_000 || intervalMs > 86_400_000) {
  throw new Error("Vendor billing scheduler interval must be from 60000 to 86400000 ms.");
}

let stopping = false;
let timer;

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    stopping = true;
    if (timer) clearTimeout(timer);
  });
}

async function runCycle() {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      signal: AbortSignal.timeout(5 * 60_000),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      process.stderr.write(`[vendor-billing-scheduler] request failed; status=${response.status}\n`);
    } else {
      const status = body?.data?.status === "skipped_locked" ? "skipped_locked" : "completed";
      process.stdout.write(`[vendor-billing-scheduler] cycle=${status}\n`);
    }
  } catch {
    process.stderr.write("[vendor-billing-scheduler] request failed; will retry\n");
  }
}

async function loop() {
  while (!stopping) {
    await runCycle();
    if (stopping) break;
    await new Promise((resolve) => {
      timer = setTimeout(resolve, intervalMs);
    });
    timer = undefined;
  }
}

await loop();
