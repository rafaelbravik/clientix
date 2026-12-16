import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (text: string) => text }));
vi.mock("@/lib/random-id", () => ({ randomId: () => "owner-trial-test-key" }));
vi.mock("@/lib/clipboard", () => ({ copyToClipboard: vi.fn() }));
vi.mock("@/app/owner/_subscription-manager", () => ({ OwnerSubscriptionManager: () => null }));

import { OwnerConsole } from "@/app/owner/_owner-console";

const fetchMock = vi.fn();

describe("duração do teste no painel do proprietário", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: { id: "tenant-1", slug: "empresa-teste", display_name: "Empresa Teste" },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  async function submitNewTenant(duration?: string) {
    render(<OwnerConsole ownerEmail="owner@example.test" />);
    fireEvent.change(screen.getByLabelText("Nome da empresa"), {
      target: { value: "Empresa Teste" },
    });
    fireEvent.change(screen.getByLabelText("Identificador"), {
      target: { value: "empresa-teste" },
    });
    fireEvent.change(screen.getByLabelText("Plano"), { target: { value: "standard" } });
    fireEvent.change(screen.getByLabelText("E-mail do administrador inicial"), {
      target: { value: "tenant.admin@example.test" },
    });
    if (duration) {
      fireEvent.change(screen.getByLabelText("Período de teste"), {
        target: { value: duration },
      });
    }
    fireEvent.submit(screen.getByRole("button", { name: "Criar empresa" }).closest("form")!);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    return JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string) as {
      subscription: {
        status: string;
        current_period_starts_at: string;
        current_period_ends_at: string;
        trial_ends_at: string | null;
      };
    };
  }

  it.each([
    { selection: undefined, days: 7 },
    { selection: "15", days: 15 },
    { selection: "30", days: 30 },
  ])("cria teste de $days dias", async ({ selection, days }) => {
    const body = await submitNewTenant(selection);
    const { subscription } = body;

    expect(subscription.status).toBe("trialing");
    expect(subscription.trial_ends_at).toBe(subscription.current_period_ends_at);
    expect(
      Date.parse(subscription.trial_ends_at!) - Date.parse(subscription.current_period_starts_at),
    ).toBe(days * 24 * 60 * 60 * 1_000);
  });

  it("permite começar com assinatura ativa, sem teste", async () => {
    const body = await submitNewTenant("none");

    expect(body.subscription.status).toBe("active");
    expect(body.subscription.trial_ends_at).toBeNull();
    expect(Date.parse(body.subscription.current_period_ends_at)).toBeGreaterThan(Date.now());
  });
});
