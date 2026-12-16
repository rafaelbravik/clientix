import { describe, expect, it } from "vitest";
import {
  DURACAO_TESTE_CLOUD_PADRAO_DIAS,
  DURACOES_TESTE_CLOUD_DIAS,
  fimDoTesteCloud,
} from "@/lib/tenant/trial-period";

describe("política de teste do Cloud", () => {
  it("oferece 7, 15 e 30 dias e usa 7 como padrão", () => {
    expect(DURACOES_TESTE_CLOUD_DIAS).toEqual([7, 15, 30]);
    expect(DURACAO_TESTE_CLOUD_PADRAO_DIAS).toBe(7);
  });

  it.each([7, 15, 30] as const)("calcula exatamente %i dias", (dias) => {
    const inicio = new Date("2026-12-16T12:00:00.000Z");
    expect(fimDoTesteCloud(inicio, dias).getTime() - inicio.getTime()).toBe(
      dias * 24 * 60 * 60 * 1_000,
    );
  });

  it("recusa uma data inicial inválida", () => {
    expect(() => fimDoTesteCloud(new Date(Number.NaN), 7)).toThrow(RangeError);
  });
});
