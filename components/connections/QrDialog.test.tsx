import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ get: vi.fn(), toastError: vi.fn() }));

vi.mock("@/lib/api/client", () => ({ apiClient: { get: h.get } }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (text: string) => text }));
vi.mock("sonner", () => ({ toast: { error: h.toastError } }));

import { QrDialog } from "./ConnectionsClient";

describe("QrDialog", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    h.get.mockResolvedValue({ data: { status: "STARTING" } });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("offers a confirmed new QR when WAHA remains STARTING past the timeout", async () => {
    const onForcePair = vi.fn().mockResolvedValue(undefined);

    render(
      <QrDialog
        sessionId="channel-1"
        title="Reconectar WhatsApp"
        wahaConfigured
        onClose={vi.fn()}
        onConnected={vi.fn()}
        onForcePair={onForcePair}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });

    expect(
      screen.getByText(
        "O WAHA está preparando esta sessão há mais de 30 segundos. Verifique novamente ou gere um novo QR.",
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Gerar novo QR" }));

    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(onForcePair).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Desconectar e gerar QR" }));
      await Promise.resolve();
    });

    expect(onForcePair).toHaveBeenCalledWith("channel-1");
  });
});
