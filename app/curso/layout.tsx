import type { ReactNode } from "react";
import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";
import { idiomaDoVisitante } from "@/lib/i18n/idiomaAnonimo";

/** O curso é público e escolhe idioma pelo navegador, sem exigir sessão. */
export default async function CursoLayout({ children }: { children: ReactNode }) {
  const idioma = await idiomaDoVisitante(null);

  return <IdiomaProvider locale={idioma}>{children}</IdiomaProvider>;
}
