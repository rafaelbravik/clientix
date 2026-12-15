import { CursoClient } from "./_client";
import { traduzir } from "@/lib/i18n/dicionario";
import { idiomaDoVisitante } from "@/lib/i18n/idiomaAnonimo";

export async function generateMetadata() {
  const idioma = await idiomaDoVisitante(null);
  return {
    title: traduzir("Central de aprendizagem", idioma),
    description: traduzir(
      "Aprenda os principais fluxos do sistema com aulas práticas e demonstrações guiadas.",
      idioma,
    ),
    robots: { index: true, follow: true },
  };
}

/** Conteúdo público e educativo; não carrega dados de nenhuma organização. */
export default function CursoPage() {
  return <CursoClient />;
}
