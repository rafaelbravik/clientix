#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { Client } = require("pg");
const approved = process.env.CONTROL_PLANE_MIGRATIONS_APPROVED === "yes";
const connectionString = process.env.CONTROL_PLANE_DATABASE_ADMIN_URL || "";
const runtimeDatabaseUrl = process.env.CONTROL_PLANE_DATABASE_URL || "";
const vendorDatabaseUrl = process.env.SUPABASE_DB_URL || "";
const customerDatabaseUrl = process.env.CLIENTIX_CUSTOMER_DATABASE_URL || "";

function sameDatabase(first, second) {
  try {
    const a = new URL(first);
    const b = new URL(second);
    return (
      a.hostname.toLowerCase() === b.hostname.toLowerCase() &&
      (a.port || "5432") === (b.port || "5432") &&
      decodeURIComponent(a.pathname.replace(/\/$/, "")) ===
        decodeURIComponent(b.pathname.replace(/\/$/, ""))
    );
  } catch {
    return true;
  }
}

if (!approved)
  throw new Error("Set CONTROL_PLANE_MIGRATIONS_APPROVED=yes for an explicit migration run.");
if (
  !connectionString ||
  !runtimeDatabaseUrl ||
  !vendorDatabaseUrl ||
  !sameDatabase(connectionString, vendorDatabaseUrl) ||
  !sameDatabase(runtimeDatabaseUrl, vendorDatabaseUrl) ||
  (customerDatabaseUrl && sameDatabase(connectionString, customerDatabaseUrl))
) {
  throw new Error(
    "Vendor migrations require the Vendor-only Supabase database and its dedicated runtime role.",
  );
}

const runtimeDatabaseRole = decodeURIComponent(new URL(runtimeDatabaseUrl).username);
if (
  runtimeDatabaseRole !== "clientix_control_plane" &&
  !runtimeDatabaseRole.startsWith("clientix_control_plane.")
) {
  throw new Error("CONTROL_PLANE_DATABASE_URL must use the dedicated clientix_control_plane role.");
}

const migrationsDir = fileURLToPath(new URL("./control-plane-migrations/", import.meta.url));
const files = (await readdir(migrationsDir)).filter((name) => name.endsWith(".sql")).sort();
if (files.length === 0) throw new Error("No Control Plane migrations were packaged.");

const migrations = await Promise.all(
  files.map(async (filename) => {
    const sql = await readFile(join(migrationsDir, filename), "utf8");
    const normalized = sql.replace(/\r\n/g, "\n").trim();
    return {
      version: filename.replace(/\.sql$/, ""),
      sql,
      checksum: createHash("sha256").update(normalized, "utf8").digest("hex"),
    };
  }),
);

const client = new Client({ connectionString });
await client.connect();
let locked = false;
try {
  const runtimeRole = await client.query(`
    select r.rolcanlogin, r.rolsuper, r.rolcreatedb, r.rolcreaterole,
           r.rolreplication, r.rolbypassrls,
           not exists (select 1 from pg_auth_members m where m.member = r.oid) as no_memberships
      from pg_roles r
     where r.rolname = 'clientix_control_plane'
  `);
  const role = runtimeRole.rows[0];
  if (
    !role?.rolcanlogin ||
    role.rolsuper ||
    role.rolcreatedb ||
    role.rolcreaterole ||
    role.rolreplication ||
    role.rolbypassrls ||
    !role.no_memberships
  ) {
    throw new Error(
      "Create a login role named clientix_control_plane without elevated privileges before migrating.",
    );
  }

  await client.query("select pg_advisory_lock(8182838485868788)");
  locked = true;
  await client.query("create schema if not exists control_plane");
  await client.query(`create table if not exists control_plane.schema_migrations (
    version text primary key,
    checksum text not null,
    applied_at timestamptz not null default now()
  )`);
  const applied = await client.query(
    "select version, checksum from control_plane.schema_migrations",
  );
  const appliedByVersion = new Map(applied.rows.map((row) => [row.version, row.checksum]));

  for (const migration of migrations) {
    const checksum = appliedByVersion.get(migration.version);
    if (checksum && checksum !== migration.checksum) {
      throw new Error(`Control Plane migration checksum mismatch: ${migration.version}`);
    }
  }

  let appliedCount = 0;
  for (const migration of migrations) {
    if (appliedByVersion.has(migration.version)) continue;
    await client.query("begin");
    try {
      await client.query(migration.sql);
      await client.query(
        "insert into control_plane.schema_migrations(version, checksum) values ($1, $2)",
        [migration.version, migration.checksum],
      );
      await client.query("commit");
      appliedCount += 1;
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    }
  }
  process.stdout.write(`[vendor-migrator] applied=${appliedCount} total=${migrations.length}\n`);
} finally {
  if (locked)
    await client.query("select pg_advisory_unlock(8182838485868788)").catch(() => undefined);
  await client.end();
}
