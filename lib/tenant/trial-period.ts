export const DURACOES_TESTE_CLOUD_DIAS = [7, 15, 30] as const;
export const DURACAO_TESTE_CLOUD_PADRAO_DIAS = 7;

export type DuracaoTesteCloudDias = (typeof DURACOES_TESTE_CLOUD_DIAS)[number];

const MILISSEGUNDOS_POR_DIA = 24 * 60 * 60 * 1_000;

/** Calcula o fim de um teste contando dias completos a partir do início informado. */
export function fimDoTesteCloud(inicio: Date, dias: DuracaoTesteCloudDias): Date {
  if (!Number.isFinite(inicio.getTime())) {
    throw new RangeError("Informe uma data válida para iniciar o teste.");
  }

  return new Date(inicio.getTime() + dias * MILISSEGUNDOS_POR_DIA);
}
