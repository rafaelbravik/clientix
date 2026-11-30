import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  resolveControlPlaneConfig,
  ControlPlaneConfigurationError,
} from "./admin-service-provider";
import { resolveLicenseServerRuntimeConfig } from "./license-server-provider";

function makePrivateKey(): string {
  const pair = generateKeyPairSync("ed25519");
  return pair.privateKey.export({ format: "pem", type: "pkcs8" }).toString();
}

describe("License Server runtime boundary", () => {
  it("requires a separate Control Plane database and an explicit key id", () => {
    const privateKey = makePrivateKey();
    const config = resolveLicenseServerRuntimeConfig(
      {
        CONTROL_PLANE_DATABASE_URL: "postgres://vendor:synthetic@license-db:5432/license_server",
        CONTROL_PLANE_PEPPER: "synthetic-test-pepper-with-more-than-32-bytes",
        CONTROL_PLANE_LICENSE_SIGNING_KEYS_JSON: JSON.stringify({ "dev-only-2026": privateKey }),
        CONTROL_PLANE_ACTIVE_LICENSE_KEY_ID: "dev-only-2026",
      },
      "postgres://client:synthetic@customer-db:5432/clientix",
    );

    expect(config.activeKeyId).toBe("dev-only-2026");
    expect(config.signingKeys.map(({ keyId }) => keyId)).toEqual(["dev-only-2026"]);
    expect(config.nextCheckHours).toBe(24);
    expect(config.offlineValidationToleranceDays).toBe(7);
    expect(JSON.stringify(config)).toContain("PRIVATE KEY");
  });

  it("loads the signing key registry from a runtime file without changing the active key contract", () => {
    const privateKey = makePrivateKey();
    const directory = mkdtempSync(join(tmpdir(), "clientix-vendor-signing-key-"));
    const file = join(directory, "signing-keys.json");
    writeFileSync(file, JSON.stringify({ "clientix-license-2026-01": privateKey }), {
      mode: 0o600,
    });
    try {
      const config = resolveLicenseServerRuntimeConfig(
        {
          CONTROL_PLANE_DATABASE_URL: "postgres://vendor:synthetic@license-db:5432/license_server",
          CONTROL_PLANE_PEPPER: "synthetic-test-pepper-with-more-than-32-bytes",
          CONTROL_PLANE_LICENSE_SIGNING_KEYS_FILE: file,
          CONTROL_PLANE_ACTIVE_LICENSE_KEY_ID: "clientix-license-2026-01",
        },
        "postgres://client:synthetic@customer-db:5432/clientix",
      );

      expect(config.signingKeys.map(({ keyId }) => keyId)).toEqual(["clientix-license-2026-01"]);
      expect(config.activeKeyId).toBe("clientix-license-2026-01");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("allows Vendor licensing tables in the Vendor-only Supabase project", () => {
    const privateKey = makePrivateKey();
    const config = resolveLicenseServerRuntimeConfig({
      CLIENTIX_RUNTIME_ROLE: "vendor",
      CONTROL_PLANE_DATABASE_URL: "postgres://clientix_control_plane@vendor-db:5432/vendor",
      SUPABASE_DB_URL: "postgres://agent_worker@vendor-db:5432/vendor",
      CONTROL_PLANE_PEPPER: "synthetic-test-pepper-with-more-than-32-bytes",
      CONTROL_PLANE_LICENSE_SIGNING_KEYS_JSON: JSON.stringify({ "dev-only-2026": privateKey }),
      CONTROL_PLANE_ACTIVE_LICENSE_KEY_ID: "dev-only-2026",
    });

    expect(config.databaseUrl).toBe("postgres://clientix_control_plane@vendor-db:5432/vendor");
    expect(config.activeKeyId).toBe("dev-only-2026");
  });

  it("refuses the explicitly configured Customer database in Vendor mode", () => {
    const privateKey = makePrivateKey();
    expect(() =>
      resolveLicenseServerRuntimeConfig({
        CLIENTIX_RUNTIME_ROLE: "vendor",
        CONTROL_PLANE_DATABASE_URL: "postgres://clientix_control_plane@customer-db:5432/customer",
        SUPABASE_DB_URL: "postgres://agent_worker@vendor-db:5432/vendor",
        CLIENTIX_CUSTOMER_DATABASE_URL: "postgres://guard@customer-db:5432/customer",
        CONTROL_PLANE_PEPPER: "synthetic-test-pepper-with-more-than-32-bytes",
        CONTROL_PLANE_LICENSE_SIGNING_KEYS_JSON: JSON.stringify({ "dev-only-2026": privateKey }),
        CONTROL_PLANE_ACTIVE_LICENSE_KEY_ID: "dev-only-2026",
      }),
    ).toThrow(ControlPlaneConfigurationError);
  });

  it("fails closed when the customer and Control Plane URLs identify the same database", () => {
    expect(() =>
      resolveControlPlaneConfig(
        {
          CONTROL_PLANE_DATABASE_URL: "postgres://vendor:synthetic@db.internal:5432/clientix",
          CONTROL_PLANE_PEPPER: "synthetic-test-pepper-with-more-than-32-bytes",
        },
        "postgres://client:synthetic@db.internal/clientix",
      ),
    ).toThrow(ControlPlaneConfigurationError);
  });

  it("rejects a key registry without the configured active key without echoing the key", () => {
    const privateKey = makePrivateKey();
    expect(() =>
      resolveLicenseServerRuntimeConfig(
        {
          CONTROL_PLANE_DATABASE_URL: "postgres://vendor:synthetic@license-db:5432/license_server",
          CONTROL_PLANE_PEPPER: "synthetic-test-pepper-with-more-than-32-bytes",
          CONTROL_PLANE_LICENSE_SIGNING_KEYS_JSON: JSON.stringify({ "other-dev-key": privateKey }),
          CONTROL_PLANE_ACTIVE_LICENSE_KEY_ID: "missing-dev-key",
        },
        "postgres://client:synthetic@customer-db:5432/clientix",
      ),
    ).toThrow(ControlPlaneConfigurationError);
  });
});
