import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const MIGRATION_PATH = "supabase/migrations/20261201170000_9070_webchat_auto_invite.sql";

describe("migration 9070 do convite automático WebChat", () => {
  it("fica antes da varredura anon e está registrada no manifesto com checksums atuais", () => {
    const migration = readFileSync(MIGRATION_PATH, "utf8");
    const baseline = readFileSync("supabase/baseline.sql", "utf8");
    const manifest = JSON.parse(readFileSync("supabase/manifest.json", "utf8")) as {
      schema_target: string;
      baseline: { checksum: string; size_bytes: number; incorporated_through_sequence: number };
      migrations: Array<{ file: string; sequence: number; checksum: string; size_bytes?: number }>;
    };
    const migrationInfo = manifest.migrations.find((entry) => entry.file === MIGRATION_PATH.split("/").at(-1));
    const sha256 = (content: string) => createHash("sha256").update(content).digest("hex");

    const migrationPosition = baseline.indexOf(migration);
    const anonScanPosition = baseline.indexOf("-- ---- VARREDURA anon:");
    expect(migrationPosition).toBeGreaterThanOrEqual(0);
    expect(anonScanPosition).toBeGreaterThan(migrationPosition);
    expect(manifest.schema_target).toBe("9071");
    expect(manifest.baseline.incorporated_through_sequence).toBe(9071);
    expect(manifest.baseline.size_bytes).toBe(Buffer.byteLength(baseline));
    expect(manifest.baseline.checksum).toBe(sha256(baseline));
    expect(migrationInfo).toMatchObject({ sequence: 9070, size_bytes: Buffer.byteLength(migration) });
    expect(migrationInfo?.checksum).toBe(sha256(migration));
  });

  it("deduplica por contato e não expõe a tabela nem o conteúdo do convite", () => {
    const migration = readFileSync(MIGRATION_PATH, "utf8");

    expect(migration).toMatch(/primary key \(organization_id, contact_id\)/i);
    expect(migration).toMatch(/force row level security/i);
    expect(migration).toMatch(/revoke all on public\.webchat_auto_invites from public, anon, authenticated, service_role/i);
    expect(migration).toMatch(/grant execute on function public\.fn_webchat_auto_invite_reserve[\s\S]+to service_role/i);
    expect(migration).not.toMatch(/grant (select|insert|update|delete|all)[\s\S]+webchat_auto_invites[\s\S]+to (anon|authenticated|service_role)/i);
  });
});
