import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({ t: (text: string) => text }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => h.t }));

import { OwnerSubscriptionManager } from "@/app/owner/_subscription-manager";

const fetchMock = vi.fn();

describe("duração do teste na administração da assinatura", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          plan: "standard",
          subscription: null,
          plans: [{ slug: "standard", name: "Standard" }],
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("inicia com 7 dias e recalcula o período ao escolher 15 ou 30", async () => {
    render(<OwnerSubscriptionManager organizationId="tenant-1" />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Salvar assinatura" })).toBeEnabled();
    });
    const status = await screen.findByLabelText("Status da assinatura");

    fireEvent.change(status, { target: { value: "trialing" } });
    const duration = screen.getByLabelText("Duração do teste");
    expect(duration).toHaveValue("7");

    const start = screen.getByLabelText("Período iniciado em") as HTMLInputElement;
    const trialEnd = screen.getByLabelText("Teste válido até") as HTMLInputElement;
    fireEvent.change(duration, { target: { value: "15" } });
    expect(Date.parse(trialEnd.value) - Date.parse(start.value)).toBe(15 * 24 * 60 * 60 * 1_000);

    fireEvent.change(duration, { target: { value: "30" } });
    expect(Date.parse(trialEnd.value) - Date.parse(start.value)).toBe(30 * 24 * 60 * 60 * 1_000);
  });
});
