import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  loadAuthUser: vi.fn(),
  orgAtivaDaApi: vi.fn(),
  requireSupportWrite: vi.fn(),
  fetch: vi.fn(),
  row: { waha_session_name: "org_123_session", archived_at: null as string | null } as {
    waha_session_name: string | null;
    archived_at: string | null;
  } | null,
}));

vi.mock("@/lib/impersonate/support", () => ({
  requireSupportWrite: mocks.requireSupportWrite,
}));
vi.mock("@/lib/auth/server", () => ({ loadAuthUser: mocks.loadAuthUser }));
vi.mock("@/lib/auth/require-role", () => ({ orgAtivaDaApi: mocks.orgAtivaDaApi }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

describe("GET /api/v1/channel-sessions/[id]/qr", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.row = { waha_session_name: "org_123_session", archived_at: null };
    mocks.requireSupportWrite.mockResolvedValue(null);
    mocks.loadAuthUser.mockResolvedValue({ id: "user-1" });
    mocks.orgAtivaDaApi.mockResolvedValue({ ok: true, org: { orgId: "org-1" } });
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn(async () => ({ data: mocks.row, error: null })),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    mocks.createClient.mockResolvedValue({ from: vi.fn(() => query) });
    vi.stubEnv("WAHA_API_BASE_URL", "http://waha.local");
    vi.stubEnv("WAHA_API_KEY", "secret-local");
    vi.stubGlobal("fetch", mocks.fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("busca e devolve a imagem binária como image/png", async () => {
    mocks.fetch.mockResolvedValue(
      new Response(new Uint8Array([137, 80, 78, 71]), {
        headers: { "content-type": "image/png" },
      }),
    );
    const { GET } = await import("./route");

    const response = await GET(
      new NextRequest("http://localhost/api/v1/channel-sessions/channel-1/qr"),
      { params: Promise.resolve({ id: "channel-1" }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([137, 80, 78, 71]);
    expect(mocks.fetch).toHaveBeenCalledWith(
      "http://waha.local/api/org_123_session/auth/qr?format=image",
      expect.objectContaining({
        headers: { "X-Api-Key": "secret-local", Accept: "image/png" },
        cache: "no-store",
        redirect: "error",
      }),
    );
  });

  it("não pede QR para sessão arquivada nem para canal inexistente", async () => {
    const { GET } = await import("./route");
    mocks.row = { waha_session_name: "org_123_session", archived_at: "2026-01-01T00:00:00Z" };
    const archived = await GET(
      new NextRequest("http://localhost/api/v1/channel-sessions/channel-1/qr"),
      { params: Promise.resolve({ id: "channel-1" }) },
    );
    expect(archived.status).toBe(409);

    mocks.row = null;
    const missing = await GET(
      new NextRequest("http://localhost/api/v1/channel-sessions/missing/qr"),
      { params: Promise.resolve({ id: "missing" }) },
    );
    expect(missing.status).toBe(404);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
