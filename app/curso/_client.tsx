"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { marcaEhADoProduto } from "@/lib/branding";
import { useMarcaDaInstalacao } from "@/lib/branding/contexto";
import { useAplicarIdioma, useIdioma, useT } from "@/lib/i18n/IdiomaProvider";
import type { Idioma } from "@/lib/i18n/idiomas";
import catalogoCurso from "./catalogo.json";
import {
  ArrowRight,
  BookOpen,
  CaretRight,
  CheckCircle,
  ListChecks,
  MagnifyingGlass,
  Play,
  X,
} from "@/lib/ui/icons";

type Alvo =
  | "abas"
  | "acoes"
  | "busca"
  | "conversa"
  | "ficha"
  | "lista"
  | "lote"
  | "mensagens"
  | "topo"
  | "composer"
  | "radar-resumo"
  | "radar-critico"
  | "radar-risco"
  | "radar-voo"
  | "radar-responsavel"
  | "radar-acoes"
  | "radar-assumir"
  | "radar-assumido"
  | "radar-conversa"
  | "radar-cliente-conversa"
  | "radar-cliente-sem-conversa"
  | "radar-funil"
  | "radar-demanda-quadro"
  | "radar-demanda"
  | "radar-proximo-passo"
  | "radar-quadro-vazio"
  | "agenda-partes"
  | "agenda-periodo"
  | "agenda-visoes"
  | "agenda-mes"
  | "agenda-pessoas"
  | "agenda-pessoa"
  | "agenda-todos"
  | "agenda-abas"
  | "agenda-aprovar"
  | "agenda-passados"
  | "agenda-presenca"
  | "agenda-cancelados"
  | "agenda-bloco"
  | "agenda-painel"
  | "agenda-acoes"
  | "agenda-novo-botao"
  | "agenda-novo-dados"
  | "agenda-novo-cliente"
  | "agenda-novo-resumo"
  | "agenda-novo-horario"
  | "agenda-tipos-livres"
  | "agenda-horario-livre"
  | "agenda-grade-confirmar"
  | "agenda-remarcar-lista"
  | "agenda-remarcar-calendario"
  | "agenda-cancelar"
  | "respostas-01-01"
  | "respostas-01-02"
  | "respostas-01-03"
  | "respostas-01-04"
  | "respostas-02-01"
  | "respostas-02-02"
  | "respostas-02-03"
  | "respostas-02-04"
  | "respostas-02-05"
  | "respostas-03-01"
  | "respostas-03-02"
  | "respostas-03-03"
  | "respostas-03-04"
  | "respostas-04-01"
  | "respostas-04-02"
  | "respostas-04-03"
  | "respostas-04-04"
  | "respostas-05-01"
  | "respostas-05-02"
  | "respostas-05-03"
  | "prospeccao-01-01"
  | "prospeccao-01-02"
  | "prospeccao-01-03"
  | "prospeccao-01-04"
  | "prospeccao-01-05"
  | "prospeccao-02-01"
  | "prospeccao-02-02"
  | "prospeccao-02-03"
  | "prospeccao-02-04"
  | "prospeccao-02-05"
  | "prospeccao-03-01"
  | "prospeccao-03-02"
  | "prospeccao-03-03"
  | "prospeccao-03-04"
  | "prospeccao-04-01"
  | "prospeccao-04-02"
  | "prospeccao-04-03"
  | "prospeccao-04-04"
  | "prospeccao-04-05"
  | "prospeccao-04-06"
  | "prospeccao-04-07"
  | "funis-01-01"
  | "funis-01-02"
  | "funis-01-03"
  | "funis-01-04"
  | "funis-02-01"
  | "funis-02-02"
  | "funis-02-03"
  | "funis-02-04"
  | "funis-02-05"
  | "funis-02-06"
  | "funis-03-01"
  | "funis-03-02"
  | "funis-03-03"
  | "funis-03-04"
  | "funis-03-05"
  | "funis-03-06"
  | "funis-04-01"
  | "funis-04-02"
  | "funis-04-03"
  | "funis-04-04"
  | "funis-05-01"
  | "funis-05-02"
  | "funis-05-03"
  | "funis-05-04"
  | "funis-05-05"
  | "funis-05-06"
  | "funis-05-07"
  | "funis-06-01"
  | "funis-06-02"
  | "funis-06-03"
  | "funis-06-04"
  | "funis-06-05"
  | "funis-07-01"
  | "funis-07-02"
  | "funis-07-03"
  | "funis-07-04"
  | "funis-07-05"
  | "funis-07-06"
  | "funis-07-07"
  | "campanhas-01-01"
  | "campanhas-01-02"
  | "campanhas-01-03"
  | "campanhas-01-04"
  | "campanhas-01-05"
  | "campanhas-01-06"
  | "campanhas-01-07"
  | "campanhas-02-01"
  | "campanhas-02-02"
  | "campanhas-02-03"
  | "campanhas-02-04"
  | "campanhas-02-05"
  | "campanhas-02-06"
  | "campanhas-02-07"
  | "campanhas-03-01"
  | "campanhas-03-02"
  | "campanhas-03-03"
  | "campanhas-03-04"
  | "campanhas-03-05"
  | "campanhas-03-06"
  | "campanhas-04-01"
  | "campanhas-04-02"
  | "campanhas-04-03"
  | "campanhas-04-04"
  | "campanhas-04-05"
  | "campanhas-04-06"
  | "campanhas-04-07"
  | "contatos-01-01"
  | "contatos-01-02"
  | "contatos-01-03"
  | "contatos-01-04"
  | "contatos-02-01"
  | "contatos-02-02"
  | "contatos-02-03"
  | "contatos-02-04"
  | "contatos-02-05"
  | "contatos-02-06"
  | "contatos-02-07"
  | "contatos-03-01"
  | "contatos-03-02"
  | "contatos-03-03"
  | "contatos-04-01"
  | "contatos-04-02"
  | "contatos-04-03"
  | "contatos-04-04"
  | "contatos-05-01"
  | "contatos-05-02"
  | "contatos-05-03"
  | "contatos-05-04"
  | "contatos-05-05"
  | "contatos-05-06"
  | "contatos-06-01"
  | "contatos-06-02"
  | "contatos-06-03"
  | "contatos-06-04"
  | "contatos-07-01"
  | "contatos-07-02"
  | "contatos-07-03"
  | "contatos-07-04"
  | "contatos-07-05"
  | "empresas-01-01"
  | "empresas-01-02"
  | "empresas-01-03"
  | "empresas-01-04"
  | "empresas-01-05"
  | "empresas-01-06"
  | "empresas-02-01"
  | "empresas-02-02"
  | "empresas-02-03"
  | "empresas-02-04"
  | "empresas-02-05"
  | "pessoas-01-01"
  | "pessoas-01-02"
  | "pessoas-01-03"
  | "pessoas-01-04"
  | "pessoas-01-05"
  | "pessoas-02-01"
  | "pessoas-02-02"
  | "pessoas-02-03"
  | "captura-inteira";
const NOME_DA_MARCA_DO_CURSO = "ClientiX Agência";

type Captura = keyof typeof catalogoCurso.captures;
type RegiaoDeClique = { x: number; y: number; w: number; h: number };
type Passo = {
  titulo: string;
  texto: string;
  alvo?: Alvo;
  alvoTexto?: string;
  captura?: Captura;
  legendas?: string[];
  dica?: string;
  capturaAnotada?: boolean;
};
type Aula = {
  id: string;
  titulo: string;
  resumo: string;
  passos: Passo[];
};

const MODULOS_CURSO = catalogoCurso.modules;
type GrupoDoMenuDoCurso = {
  id: string;
  label: string;
  itens: { href: string; label: string }[];
  hub?: { label: string };
};
const CURSO_MENU = catalogoCurso.menu as GrupoDoMenuDoCurso[];
const ORDEM_DOS_MODULOS_CURSO = new Map(
  MODULOS_CURSO.map((modulo, indice): [string, number] => [modulo.href, indice]),
);
const AULAS_POR_MODULO = catalogoCurso.aulasPorModulo as Record<string, Aula[]>;
const AULAS = AULAS_POR_MODULO["/app/inbox"] ?? [];
const AULAS_RADAR = AULAS_POR_MODULO["/app/radar"] ?? [];
const TODAS_AS_AULAS = Object.values(AULAS_POR_MODULO).flat();
const TOTAL_PASSOS = TODAS_AS_AULAS.reduce((total, aula) => total + aula.passos.length, 0);

function moduloDaAula(id: string | null): string | null {
  if (!id) return null;
  return (
    Object.entries(AULAS_POR_MODULO).find(([, aulas]) =>
      aulas.some((item) => item.id === id),
    )?.[0] ?? null
  );
}

const CAMINHOS_DAS_CAPTURAS = catalogoCurso.captures as Record<
  Captura,
  { src: string; anotacao?: string; largura: number; altura: number; clicar?: RegiaoDeClique }
>;

const AREAS_DESTAQUE: Record<Alvo, { left: string; top: string; width: string; height: string }> = {
  abas: { left: "17%", top: "20%", width: "23%", height: "10%" },
  acoes: { left: "38%", top: "8%", width: "40%", height: "13%" },
  busca: { left: "17%", top: "8%", width: "23%", height: "13%" },
  conversa: { left: "38%", top: "17%", width: "40%", height: "66%" },
  ficha: { left: "78%", top: "8%", width: "22%", height: "88%" },
  lista: { left: "17%", top: "20%", width: "23%", height: "56%" },
  lote: { left: "17%", top: "19%", width: "23%", height: "13%" },
  mensagens: { left: "38%", top: "17%", width: "40%", height: "66%" },
  topo: { left: "38%", top: "8%", width: "40%", height: "13%" },
  composer: { left: "38%", top: "82%", width: "40%", height: "17%" },
  "radar-resumo": { left: "19%", top: "10%", width: "78%", height: "27%" },
  "radar-critico": { left: "19%", top: "35%", width: "78%", height: "14%" },
  "radar-risco": { left: "19%", top: "65%", width: "78%", height: "12%" },
  "radar-voo": { left: "19%", top: "70%", width: "78%", height: "15%" },
  "radar-responsavel": { left: "26%", top: "35%", width: "48%", height: "53%" },
  "radar-acoes": { left: "86%", top: "36%", width: "12%", height: "57%" },
  "radar-assumir": { left: "87%", top: "39%", width: "11%", height: "10%" },
  "radar-assumido": { left: "20%", top: "40%", width: "77%", height: "13%" },
  "radar-conversa": { left: "37%", top: "27%", width: "42%", height: "59%" },
  "radar-cliente-conversa": { left: "20%", top: "66%", width: "77%", height: "12%" },
  "radar-cliente-sem-conversa": { left: "20%", top: "56%", width: "77%", height: "13%" },
  "radar-funil": { left: "68%", top: "0%", width: "32%", height: "100%" },
  "radar-demanda-quadro": { left: "20%", top: "19%", width: "78%", height: "17%" },
  "radar-demanda": { left: "78%", top: "42%", width: "21%", height: "32%" },
  "radar-proximo-passo": { left: "78%", top: "56%", width: "21%", height: "13%" },
  "radar-quadro-vazio": { left: "20%", top: "20%", width: "78%", height: "13%" },
  "agenda-partes": { left: "19.5%", top: "10.7%", width: "77.7%", height: "43.7%" },
  "agenda-periodo": { left: "19.5%", top: "29.2%", width: "66.3%", height: "12.2%" },
  "agenda-visoes": { left: "85%", top: "36%", width: "12.1%", height: "5.4%" },
  "agenda-mes": { left: "19.5%", top: "42.4%", width: "77.7%", height: "57.3%" },
  "agenda-pessoas": { left: "78.6%", top: "35.9%", width: "6.7%", height: "5.4%" },
  "agenda-pessoa": { left: "74.7%", top: "35.9%", width: "10.6%", height: "5.4%" },
  "agenda-todos": { left: "78.6%", top: "35.9%", width: "6.7%", height: "5.4%" },
  "agenda-abas": { left: "19.5%", top: "41.4%", width: "77.7%", height: "5.2%" },
  "agenda-aprovar": { left: "78.7%", top: "47.6%", width: "6.5%", height: "5.4%" },
  "agenda-passados": { left: "19.6%", top: "63.9%", width: "77.4%", height: "14.6%" },
  "agenda-presenca": { left: "19.6%", top: "70.3%", width: "77.4%", height: "8.1%" },
  "agenda-cancelados": { left: "19.6%", top: "46.2%", width: "77.4%", height: "8.1%" },
  "agenda-bloco": { left: "54.4%", top: "67%", width: "11.2%", height: "6.9%" },
  "agenda-painel": { left: "74.5%", top: "0%", width: "24.3%", height: "100%" },
  "agenda-acoes": { left: "74.5%", top: "70.7%", width: "24.3%", height: "27.3%" },
  "agenda-novo-botao": { left: "85.2%", top: "29.2%", width: "12%", height: "5.4%" },
  "agenda-novo-dados": { left: "29.1%", top: "11.3%", width: "69.8%", height: "36%" },
  "agenda-novo-cliente": { left: "29.1%", top: "11.2%", width: "69.7%", height: "15%" },
  "agenda-novo-resumo": { left: "28.2%", top: "19.4%", width: "70.5%", height: "80.3%" },
  "agenda-novo-horario": { left: "48.5%", top: "56.4%", width: "48.3%", height: "43.6%" },
  "agenda-tipos-livres": { left: "19.5%", top: "78.6%", width: "77.7%", height: "4.3%" },
  "agenda-horario-livre": { left: "33.4%", top: "47.7%", width: "11.5%", height: "4.4%" },
  "agenda-grade-confirmar": { left: "48.8%", top: "76.5%", width: "28%", height: "15.9%" },
  "agenda-remarcar-lista": { left: "84.5%", top: "47.6%", width: "11.9%", height: "5.4%" },
  "agenda-remarcar-calendario": { left: "28.2%", top: "32.2%", width: "49.7%", height: "39.6%" },
  "agenda-cancelar": { left: "69.9%", top: "15.6%", width: "28.8%", height: "16%" },
  "respostas-01-01": { left: "19.58333333%", top: "25.11111111%", width: "77.5%", height: "61.77777778%" },
  "respostas-01-02": { left: "34.79166667%", top: "27%", width: "8.26388889%", height: "4.22222222%" },
  "respostas-01-03": { left: "38.95833333%", top: "67.88888889%", width: "6.66666667%", height: "4.22222222%" },
  "respostas-01-04": { left: "20.76388889%", top: "27.22222222%", width: "1.94444444%", height: "3.11111111%" },
  "respostas-02-01": { left: "82.91666667%", top: "19.33333333%", width: "14.16666667%", height: "5.33333333%" },
  "respostas-02-02": { left: "33.54166667%", top: "27.23611111%", width: "32.91666667%", height: "5.77777778%" },
  "respostas-02-03": { left: "33.54166667%", top: "62.31944444%", width: "32.91666667%", height: "5.77777778%" },
  "respostas-02-04": { left: "19.58333333%", top: "25.11111111%", width: "77.5%", height: "10.66666667%" },
  "respostas-02-05": { left: "37.63888889%", top: "84.66666667%", width: "39.72222222%", height: "7.55555556%" },
  "respostas-03-01": { left: "33.54166667%", top: "74.31944444%", width: "10.55555556%", height: "5.11111111%" },
  "respostas-03-02": { left: "33.54166667%", top: "28.22222222%", width: "32.91666667%", height: "8%" },
  "respostas-03-03": { left: "33.54166667%", top: "73.63888889%", width: "5.27777778%", height: "8.44444444%" },
  "respostas-03-04": { left: "33.54166667%", top: "52%", width: "32.91666667%", height: "5.33333333%" },
  "respostas-04-01": { left: "33.54166667%", top: "36.56944444%", width: "32.91666667%", height: "16.86111111%" },
  "respostas-04-02": { left: "19.58333333%", top: "25.11111111%", width: "77.5%", height: "10.66666667%" },
  "respostas-04-03": { left: "31.80555556%", top: "40.55555556%", width: "36.38888889%", height: "18.88888889%" },
  "respostas-04-04": { left: "19.58333333%", top: "25.11111111%", width: "77.5%", height: "51.55555556%" },
  "respostas-05-01": { left: "19.58333333%", top: "55.77777778%", width: "77.5%", height: "10.66666667%" },
  "respostas-05-02": { left: "31.80555556%", top: "3.79166667%", width: "36.38888889%", height: "92.41666667%" },
  "respostas-05-03": { left: "19.58333333%", top: "25.11111111%", width: "77.5%", height: "10.66666667%" },
  "prospeccao-01-01": { left: "19.58333333%", top: "23.33333333%", width: "25.83333333%", height: "11.33333333%" },
  "prospeccao-01-02": { left: "20.13888889%", top: "14%", width: "35.97222222%", height: "5.33333333%" },
  "prospeccao-01-03": { left: "20.13888889%", top: "41%", width: "23.05555556%", height: "3.55555556%" },
  "prospeccao-01-04": { left: "45.48611111%", top: "37.66666667%", width: "16.3422309%", height: "3.11111111%" },
  "prospeccao-01-05": { left: "66.875%", top: "32.33333333%", width: "5%", height: "4.22222222%" },
  "prospeccao-02-01": { left: "85.90277778%", top: "11.77777778%", width: "10.625%", height: "5.33333333%" },
  "prospeccao-02-02": { left: "21.59722222%", top: "29.66666667%", width: "64.93055556%", height: "5.77777778%" },
  "prospeccao-02-03": { left: "21.59722222%", top: "54.77777778%", width: "24.30555556%", height: "5.77777778%" },
  "prospeccao-02-04": { left: "21.59722222%", top: "34.11111111%", width: "20.13888889%", height: "5.77777778%" },
  "prospeccao-02-05": { left: "21.59722222%", top: "87.88888889%", width: "20.13888889%", height: "5.33333333%" },
  "prospeccao-03-01": { left: "75.625%", top: "39.33333333%", width: "5.90277778%", height: "4.22222222%" },
  "prospeccao-03-02": { left: "31.80555556%", top: "1.11111111%", width: "36.38888889%", height: "97.77777778%" },
  "prospeccao-03-03": { left: "45.20833333%", top: "66%", width: "1.73611111%", height: "2.77777778%" },
  "prospeccao-03-04": { left: "54.58333333%", top: "20.33333333%", width: "10.41666667%", height: "3.11111111%" },
  "prospeccao-04-01": { left: "45.48611111%", top: "72.11111111%", width: "31.25%", height: "4%" },
  "prospeccao-04-02": { left: "45.48611111%", top: "73.55555556%", width: "24.65277778%", height: "5.77777778%" },
  "prospeccao-04-03": { left: "45.48611111%", top: "46.66666667%", width: "49.58333333%", height: "10.22222222%" },
  "prospeccao-04-04": { left: "45.48611111%", top: "37.11111111%", width: "24.65277778%", height: "5.77777778%" },
  "prospeccao-04-05": { left: "45.48611111%", top: "40.11111111%", width: "49.58333333%", height: "17.77777778%" },
  "prospeccao-04-06": { left: "45.48611111%", top: "48.22222222%", width: "33.81944444%", height: "3.55555556%" },
  "prospeccao-04-07": { left: "46.66666667%", top: "58.11111111%", width: "23.47222222%", height: "5.77777778%" },
  "funis-01-01": { left: "19.6528%", top: "22.1111%", width: "77.3611%", height: "8.8889%" },
  "funis-01-02": { left: "87.5694%", top: "16.2222%", width: "9.5139%", height: "5.3333%" },
  "funis-01-03": { left: "33.5417%", top: "49.1111%", width: "32.9167%", height: "5.3333%" },
  "funis-01-04": { left: "26.8750%", top: "24.7222%", width: "48.6806%", height: "3.6667%" },
  "funis-02-01": { left: "19.0278%", top: "21.7778%", width: "23.0556%", height: "9.7222%" },
  "funis-02-02": { left: "22.0833%", top: "54.1111%", width: "15.4167%", height: "5.7778%" },
  "funis-02-03": { left: "20.5556%", top: "69.9444%", width: "7.2917%", height: "4.0000%" },
  "funis-02-04": { left: "43.6111%", top: "62.3333%", width: "9.7917%", height: "3.1111%" },
  "funis-02-05": { left: "75.2083%", top: "31.0556%", width: "21.8056%", height: "22.2778%" },
  "funis-02-06": { left: "74.6528%", top: "8.3333%", width: "14.5139%", height: "5.1111%" },
  "funis-03-01": { left: "18.5417%", top: "15.0000%", width: "18.6111%", height: "5.3333%" },
  "funis-03-02": { left: "18.5417%", top: "15.0000%", width: "18.6111%", height: "5.3333%" },
  "funis-03-03": { left: "37.2454%", top: "36.0370%", width: "12.5694%", height: "5.3333%" },
  "funis-03-04": { left: "36.8750%", top: "15.2222%", width: "12.1528%", height: "4.8889%" },
  "funis-03-05": { left: "55.1389%", top: "19.2593%", width: "9.7222%", height: "10.5556%" },
  "funis-03-06": { left: "60.3472%", top: "15.1111%", width: "12.0833%", height: "5.1111%" },
  "funis-04-01": { left: "88.8889%", top: "8.2222%", width: "9.8611%", height: "5.3333%" },
  "funis-04-02": { left: "33.5417%", top: "15.5417%", width: "32.9167%", height: "5.7778%" },
  "funis-04-03": { left: "33.5417%", top: "31.7639%", width: "32.9167%", height: "5.7778%" },
  "funis-04-04": { left: "19.6528%", top: "72.9444%", width: "21.8056%", height: "22.2778%" },
  "funis-05-01": { left: "37.2222%", top: "54.1111%", width: "3.3333%", height: "5.3333%" },
  "funis-05-02": { left: "28.5648%", top: "0.0000%", width: "12.0139%", height: "55.0000%" },
  "funis-05-03": { left: "34.4444%", top: "40.7222%", width: "1.7361%", height: "2.7778%" },
  "funis-05-04": { left: "51.9676%", top: "29.2963%", width: "11.3194%", height: "4.8889%" },
  "funis-05-05": { left: "65.7639%", top: "74.7222%", width: "21.8056%", height: "22.2778%" },
  "funis-05-06": { left: "20.5556%", top: "54.5556%", width: "1.9444%", height: "3.1111%" },
  "funis-05-07": { left: "33.3333%", top: "89.3333%", width: "50.0000%", height: "6.8889%" },
  "funis-06-01": { left: "22.0833%", top: "54.1111%", width: "15.4167%", height: "5.7778%" },
  "funis-06-02": { left: "70.2083%", top: "2.0000%", width: "28.5417%", height: "4.0000%" },
  "funis-06-03": { left: "70.2083%", top: "17.5000%", width: "28.5417%", height: "32.1667%" },
  "funis-06-04": { left: "70.2083%", top: "42.5833%", width: "14.2708%", height: "5.7778%" },
  "funis-06-05": { left: "92.5000%", top: "78.2500%", width: "6.2500%", height: "3.1111%" },
  "funis-07-01": { left: "20.7639%", top: "23.8889%", width: "61.2500%", height: "5.7778%" },
  "funis-07-02": { left: "19.6528%", top: "29.7778%", width: "77.3611%", height: "8.8889%" },
  "funis-07-03": { left: "26.8750%", top: "31.5556%", width: "55.2083%", height: "5.7778%" },
  "funis-07-04": { left: "20.7639%", top: "36.8889%", width: "75.1389%", height: "12.5278%" },
  "funis-07-05": { left: "19.5833%", top: "31.5556%", width: "77.5000%", height: "15.7778%" },
  "funis-07-06": { left: "34.0278%", top: "38.3333%", width: "31.9444%", height: "23.3333%" },
  "funis-07-07": { left: "19.6528%", top: "22.1111%", width: "77.3611%", height: "8.8889%" },
  "campanhas-01-01": { left: "0.1389%", top: "38%", width: "16.3194%", height: "4.4444%" },
  "campanhas-01-02": { left: "19.6528%", top: "60.5556%", width: "77.3611%", height: "9.7778%" },
  "campanhas-01-03": { left: "88.3333%", top: "29.1111%", width: "7.5694%", height: "4.2222%" },
  "campanhas-01-04": { left: "24.6528%", top: "19.4444%", width: "11.6667%", height: "5.3333%" },
  "campanhas-01-05": { left: "85.4861%", top: "11.7778%", width: "11.5972%", height: "5.3333%" },
  "campanhas-01-06": { left: "34.0972%", top: "36.7778%", width: "48.4722%", height: "5.7778%" },
  "campanhas-01-07": { left: "34.0972%", top: "69.7778%", width: "24.2361%", height: "5.7778%" },
  "campanhas-02-01": { left: "85.4861%", top: "11.7778%", width: "11.5972%", height: "5.3333%" },
  "campanhas-02-02": { left: "34.0972%", top: "27.8889%", width: "48.4722%", height: "5.7778%" },
  "campanhas-02-03": { left: "34.0972%", top: "71.6667%", width: "24.0972%", height: "5.7778%" },
  "campanhas-02-04": { left: "34.0972%", top: "42.4444%", width: "12.3611%", height: "5.3333%" },
  "campanhas-02-05": { left: "34.0972%", top: "60.4444%", width: "48.4722%", height: "19.3889%" },
  "campanhas-02-06": { left: "34.0972%", top: "26.0556%", width: "48.4722%", height: "5.3333%" },
  "campanhas-02-07": { left: "55.9169%", top: "15.6667%", width: "7.5694%", height: "4.2222%" },
  "campanhas-03-01": { left: "19.6528%", top: "26.3333%", width: "77.3611%", height: "9.8889%" },
  "campanhas-03-02": { left: "70.2083%", top: "15.3333%", width: "9.0972%", height: "5.3333%" },
  "campanhas-03-03": { left: "49.7786%", top: "15.6667%", width: "10.625%", height: "4.2222%" },
  "campanhas-03-04": { left: "83.8889%", top: "47.3333%", width: "12.0139%", height: "5.3333%" },
  "campanhas-03-05": { left: "20.7639%", top: "30.5556%", width: "75.1389%", height: "5.7778%" },
  "campanhas-03-06": { left: "20.7639%", top: "26.5556%", width: "7.3611%", height: "5.3333%" },
  "campanhas-04-01": { left: "19.6528%", top: "34.8889%", width: "77.3611%", height: "9.8889%" },
  "campanhas-04-02": { left: "19.5833%", top: "21.1111%", width: "77.5%", height: "10.8889%" },
  "campanhas-04-03": { left: "83.8889%", top: "82.7778%", width: "12.0139%", height: "5.3333%" },
  "campanhas-04-04": { left: "20.7639%", top: "25.8889%", width: "37.4306%", height: "5.7778%" },
  "campanhas-04-05": { left: "44.987%", top: "15.6667%", width: "7.0833%", height: "4.2222%" },
  "campanhas-04-06": { left: "90.4861%", top: "15.3333%", width: "6.5972%", height: "5.3333%" },
  "campanhas-04-07": { left: "19.6528%", top: "26.3333%", width: "77.3611%", height: "9.8889%" },
  "contatos-01-01": { left: "45.3472%", top: "11.7778%", width: "51.7361%", height: "5.3333%" },
  "contatos-01-02": { left: "19.6528%", top: "26.3333%", width: "77.3611%", height: "5.8333%" },
  "contatos-01-03": { left: "87.8472%", top: "49.8889%", width: "3.3333%", height: "5.3333%" },
  "contatos-01-04": { left: "19.5833%", top: "91.7778%", width: "5.8333%", height: "3.5556%" },
  "contatos-02-01": { left: "20.2083%", top: "19.4444%", width: "20.8333%", height: "5.3333%" },
  "contatos-02-02": { left: "41.1343%", top: "33.3704%", width: "11.3194%", height: "4.8889%" },
  "contatos-02-03": { left: "41.1343%", top: "33.3704%", width: "11.9444%", height: "8.4444%" },
  "contatos-02-04": { left: "40.7639%", top: "19.6667%", width: "8.8194%", height: "4.8889%" },
  "contatos-02-05": { left: "47.0139%", top: "19.6667%", width: "8.9583%", height: "4.8889%" },
  "contatos-02-06": { left: "55.8333%", top: "19.6667%", width: "5.9028%", height: "4.8889%" },
  "contatos-02-07": { left: "72.2580%", top: "26.3333%", width: "8.2954%", height: "5.7778%" },
  "contatos-03-01": { left: "86.5972%", top: "11.7778%", width: "10.4861%", height: "5.3333%" },
  "contatos-03-02": { left: "31.8056%", top: "14.2778%", width: "36.3889%", height: "71.4444%" },
  "contatos-03-03": { left: "19.6528%", top: "30.7778%", width: "77.3611%", height: "7.1667%" },
  "contatos-04-01": { left: "90.4861%", top: "49.8889%", width: "3.3333%", height: "5.3333%" },
  "contatos-04-02": { left: "33.5417%", top: "69.9444%", width: "32.9167%", height: "4.4444%" },
  "contatos-04-03": { left: "56.0428%", top: "48.9444%", width: "16.4931%", height: "7.2222%" },
  "contatos-04-04": { left: "31.8056%", top: "39.4444%", width: "36.3889%", height: "21.1111%" },
  "contatos-05-01": { left: "22.9861%", top: "75.5556%", width: "8.4722%", height: "3.2222%" },
  "contatos-05-02": { left: "19.5833%", top: "10.8889%", width: "18.4722%", height: "4.8889%" },
  "contatos-05-03": { left: "19.5833%", top: "22.6667%", width: "77.5000%", height: "6.9444%" },
  "contatos-05-04": { left: "19.5833%", top: "71.3889%", width: "77.5000%", height: "20.8889%" },
  "contatos-05-05": { left: "19.5833%", top: "30.0556%", width: "17.5000%", height: "5.3333%" },
  "contatos-05-06": { left: "19.5833%", top: "30.0556%", width: "17.5000%", height: "5.3333%" },
  "contatos-06-01": { left: "19.5833%", top: "26.2222%", width: "77.5000%", height: "6.7778%" },
  "contatos-06-02": { left: "30.4167%", top: "31.1111%", width: "18.9583%", height: "21.2222%" },
  "contatos-06-03": { left: "33.5417%", top: "50.1111%", width: "32.9167%", height: "5.7778%" },
  "contatos-06-04": { left: "64.9067%", top: "50.4444%", width: "5.7639%", height: "4.2222%" },
  "contatos-07-01": { left: "25.5556%", top: "40.1111%", width: "48.8889%", height: "3.1111%" },
  "contatos-07-02": { left: "31.8056%", top: "38.3333%", width: "36.3889%", height: "23.3333%" },
  "contatos-07-03": { left: "33.5417%", top: "39.7778%", width: "32.9167%", height: "8.0000%" },
  "contatos-07-04": { left: "33.5417%", top: "47.4444%", width: "32.9167%", height: "3.5556%" },
  "contatos-07-05": { left: "77.1759%", top: "16.2222%", width: "9.7222%", height: "9.5556%" },
  "empresas-01-01": { left: "19.5833%", top: "34.6667%", width: "25.8333%", height: "11.3333%" },
  "empresas-01-02": { left: "19.5833%", top: "10.8889%", width: "25.8333%", height: "4.4444%" },
  "empresas-01-03": { left: "80.4525%", top: "28.7778%", width: "6.4377%", height: "5.4444%" },
  "empresas-01-04": { left: "19.5833%", top: "18.0000%", width: "27.5000%", height: "5.7778%" },
  "empresas-01-05": { left: "20.7639%", top: "22.5556%", width: "36.2500%", height: "4.0000%" },
  "empresas-01-06": { left: "59.6528%", top: "26.1111%", width: "7.9167%", height: "3.5556%" },
  "empresas-02-01": { left: "85.5556%", top: "11.5556%", width: "11.5278%", height: "5.3333%" },
  "empresas-02-02": { left: "33.5417%", top: "23.4722%", width: "32.6389%", height: "5.7778%" },
  "empresas-02-03": { left: "20.2083%", top: "29.8333%", width: "9.7917%", height: "3.2222%" },
  "empresas-02-04": { left: "28.4028%", top: "39.4444%", width: "28.6111%", height: "3.5556%" },
  "empresas-02-05": { left: "87.1528%", top: "10.8889%", width: "9.9306%", height: "5.3333%" },
  "pessoas-01-01": { left: "45.4167%", top: "34.6667%", width: "25.8333%", height: "11.3333%" },
  "pessoas-01-02": { left: "19.5833%", top: "10.8889%", width: "24.3750%", height: "4.4444%" },
  "pessoas-01-03": { left: "19.5833%", top: "18.0000%", width: "27.5000%", height: "5.7778%" },
  "pessoas-01-04": { left: "20.7639%", top: "26.2222%", width: "16.3889%", height: "3.2222%" },
  "pessoas-01-05": { left: "20.7639%", top: "26.1111%", width: "36.2500%", height: "3.5556%" },
  "pessoas-02-01": { left: "86.1806%", top: "11.5556%", width: "10.9028%", height: "5.3333%" },
  "pessoas-02-02": { left: "33.5417%", top: "43.4722%", width: "32.9167%", height: "5.7778%" },
  "pessoas-02-03": { left: "20.2083%", top: "29.8333%", width: "7.6389%", height: "3.2222%" },
  "captura-inteira": { left: "0%", top: "0%", width: "100%", height: "100%" },
};

function MarcaNaCaptura({ captura, logoUrl }: { captura: Captura; logoUrl: string | null }) {
  const capturasComFundoEscuro: Captura[] = [
    "admin-incidents--resolvendo-um-incidente--p3",
    "admin-meta--gerar-novo-token--p2",
    "admin-tenants--editar-e-acompanhar--p2",
    "admin-tenants--editar-e-acompanhar--p3",
    "admin-tenants--suspender-reativar-excluir--p2",
    "admin-tenants--suspender-reativar-excluir--p4",
    "admin-tenants--suspender-reativar-excluir--p5",
    "agenda-acoes",
    "agenda-cancelar",
    "agenda-novo-cliente",
    "agenda-novo-dados",
    "agenda-novo-horario",
    "agenda-novo-resumo",
    "agenda-painel",
    "agenda-remarcar-calendario",
    "agentes-02-03",
    "api-tokens--criar-um-token--p2",
    "api-tokens--criar-um-token--p3",
    "api-tokens--criar-um-token--p4",
    "api-tokens--criar-um-token--p5",
    "atividades--quem-fez-o-que--p3",
    "chamadas-01-04",
    "chamadas-02-02",
    "chamadas-02-03",
    "conexoes--acesso-da-ia--p2",
    "conexoes--acesso-da-ia--p4",
    "conexoes--janela-de-manutencao--p1",
    "conexoes--janela-de-manutencao--p2",
    "conexoes--janela-de-manutencao--p3",
    "conhecimento--conhecimento-conferir-corrigir-arquivar--p3",
    "conhecimento--conhecimento-conferir-corrigir-arquivar--p4",
    "conhecimento--conhecimento-ensinar-algo-novo--p2",
    "conhecimento--conhecimento-ensinar-algo-novo--p3",
    "conhecimento--conhecimento-ensinar-algo-novo--p4",
    "conhecimento--conhecimento-ensinar-algo-novo--p5",
    "contatos-03-02",
    "contatos-04-02",
    "contatos-04-04",
    "contatos-06-03",
    "contatos-07-01",
    "contatos-07-02",
    "contatos-07-03",
    "contatos-07-04",
    "credenciais--credenciais-cadastrar-uma-chave--p2",
    "credenciais--credenciais-cadastrar-uma-chave--p3",
    "credenciais--credenciais-cadastrar-uma-chave--p4",
    "credenciais--credenciais-cadastrar-uma-chave--p5",
    "credenciais--credenciais-trocar-renomear-excluir--p2",
    "credenciais--credenciais-trocar-renomear-excluir--p3",
    "credenciais--credenciais-trocar-renomear-excluir--p5",
    "dados-externos--cadastrar-conexao--p2",
    "dados-externos--cadastrar-conexao--p3",
    "dados-externos--cadastrar-conexao--p4",
    "dados-externos--cadastrar-conexao--p5",
    "dados-externos--cadastrar-conexao--p6",
    "dados-externos--cadastrar-conexao--p7",
    "dados-externos--testar-editar-remover--p3",
    "dados-externos--testar-editar-remover--p4",
    "dados-externos--testar-editar-remover--p5",
    "empresas-02-02",
    "equipe--conhecendo-a-equipe--p5",
    "equipe--horario-de-atendimento--p2",
    "equipe--horario-de-atendimento--p3",
    "equipe--horario-de-atendimento--p4",
    "equipe--horario-de-atendimento--p5",
    "equipe--interface-de-cada-um--p2",
    "equipe--interface-de-cada-um--p3",
    "etapas-funil-04-04",
    "extensoes--catalogo-e-versoes--p4",
    "extensoes--catalogo-e-versoes--p6",
    "fluxos-de-atendimento--fluxos-criar-e-publicar--p1",
    "follow-ups--a-fila--p4",
    "follow-ups--instalar-um-modelo--p1",
    "follow-ups--instalar-um-modelo--p2",
    "follow-ups--instalar-um-modelo--p3",
    "follow-ups--instalar-um-modelo--p4",
    "follow-ups--o-dossie--p4",
    "funis-01-03",
    "funis-04-02",
    "funis-04-03",
    "funis-05-03",
    "funis-06-02",
    "funis-06-03",
    "funis-06-04",
    "funis-06-05",
    "funis-07-06",
    "inbox-07-03",
    "inbox-07-05",
    "inbox-07-07",
    "lgpd--pedido-de-copia--p5",
    "lgpd--pedido-de-copia--p6",
    "lgpd--pedido-de-exclusao--p3",
    "memoria--memoria-voltar-versao--p2",
    "organizacao--zona-de-perigo--p2",
    "organizacao--zona-de-perigo--p3",
    "pessoas-02-02",
    "planos-tarefa-04-02",
    "planos-tarefa-04-03",
    "planos-tarefa-04-04",
    "prospeccao-03-02",
    "provedores--provedores-ligar-o-jev--p4",
    "radar-negocio",
    "respostas-02-02",
    "respostas-02-03",
    "respostas-03-01",
    "respostas-03-02",
    "respostas-03-03",
    "respostas-03-04",
    "respostas-04-01",
    "respostas-04-03",
    "respostas-05-02",
    "roteadores--roteadores-criar--p2",
    "roteadores--roteadores-criar--p3",
    "roteadores--roteadores-criar--p4",
    "roteadores--roteadores-reserva-teste-ligar--p5",
    "seguranca--ativando-a-verificacao--p2",
    "seguranca--conhecendo-a-seguranca--p6",
    "skills--skills-editar-uma-skill--p2",
    "skills--skills-editar-uma-skill--p3",
    "skills--skills-editar-uma-skill--p4",
    "skills--skills-editar-uma-skill--p5",
    "skills--skills-editar-uma-skill--p6",
    "skills--skills-versao-nova-do-catalogo--p5",
    "tarefas-02-02",
    "tarefas-02-03",
    "tarefas-02-04",
    "tarefas-02-05",
    "tarefas-03-03",
    "tarefas-05-02",
    "tarefas-05-03",
    "tarefas-06-02",
    "tarefas-06-03",
    "uso-e-orcamento--uso-definir-o-limite--p2",
    "uso-e-orcamento--uso-definir-o-limite--p3",
    "uso-e-orcamento--uso-definir-o-limite--p4",
    "webhooks--avisar-outro-sistema--p2",
    "webhooks--avisar-outro-sistema--p3",
    "webhooks--avisar-outro-sistema--p4",
    "webhooks--avisar-outro-sistema--p5",
    "webhooks--avisar-outro-sistema--p6",
    "webhooks--conhecendo-a-tela--p3",
    "webhooks--criar-fonte--p2",
    "webhooks--criar-fonte--p3",
    "webhooks--criar-fonte--p4",
    "webhooks--criar-fonte--p5",
    "webhooks--criar-fonte--p6",
    "webhooks--leads-recebidos--p4",
    "webhooks--leads-recebidos--p5",
    "webhooks--leads-recebidos--p6",
    "webhooks--ligar-ao-site--p1",
    "webhooks--ligar-ao-site--p2",
    "webhooks--ligar-ao-site--p3",
    "webhooks--ligar-ao-site--p4",
    "webhooks--ligar-ao-site--p5",
    "webhooks--ligar-ao-site--p6",
    "webhooks--ligar-ao-site--p7",
  ];
  const capturaEscura = capturasComFundoEscuro.includes(captura);
  const capturasAdminSemAvisos: Captura[] = [
    "admin-extensoes--quem-usa-cada-extensao--p4",
    "admin-google--conhecendo-a-tela--p5",
    "admin-modulos--instalar-um-modulo--p3",
    "admin-sistema--comportamento--p2",
    "admin-tenants--editar-e-acompanhar--p2",
    "admin-tenants--suspender-reativar-excluir--p4",
  ];
  const capturasAdminSemLogo: Captura[] = [
    "admin-inbox--conhecendo-a-inbox-do-admin--p1",
    "admin-inbox--conhecendo-a-inbox-do-admin--p2",
    "admin-inbox--conhecendo-a-inbox-do-admin--p3",
    "admin-inbox--conhecendo-a-inbox-do-admin--p4",
    "admin-marca--conhecendo-a-tela--p3",
    "admin-marca--conhecendo-a-tela--p4",
    "admin-marca--nome-e-cor--p3",
    "admin-marca--nome-e-cor--p4",
    "admin-marca--nome-e-cor--p5",
    "admin-marca--quando-a-cor-nao-serve--p2",
    "admin-marca--quando-a-cor-nao-serve--p3",
    "admin-marca--logo-e-icone--p1",
    "admin-marca--logo-e-icone--p2",
    "admin-marca--logo-e-icone--p3",
    "admin-marca--css-personalizado--p1",
    "admin-marca--css-personalizado--p2",
    "admin-marca--css-personalizado--p3",
    "admin-sistema--conhecendo-a-tela--p3",
    "admin-sistema--conhecendo-a-tela--p4",
    "admin-sistema--comportamento--p1",
    "admin-sistema--comportamento--p2",
    "admin-sistema--comportamento--p3",
    "admin-sistema--comportamento--p4",
    "admin-sistema--comportamento--p5",
    "admin-sistema--depende-do-servidor--p1",
    "admin-sistema--depende-do-servidor--p3",
    "admin-configuracao--itens-so-de-consulta--p1",
    "admin-configuracao--itens-so-de-consulta--p2",
    "admin-configuracao--itens-so-de-consulta--p3",
    "admin-configuracao--itens-so-de-consulta--p4",
  ];
  if (capturasAdminSemLogo.includes(captura)) return null;
  const adminComAvisos =
    captura.startsWith("admin-") && !capturasAdminSemAvisos.includes(captura);
  const capturasConexoesSemCabecalho: Captura[] = [
    "conexoes--protecao-de-envio--p1",
    "conexoes--protecao-de-envio--p2",
    "conexoes--protecao-de-envio--p3",
    "conexoes--protecao-de-envio--p4",
    "conexoes--protecao-de-envio--p5",
    "conexoes--renomear-pausar-excluir--p1",
    "conexoes--renomear-pausar-excluir--p5",
  ];
  const conexaoSemCabecalho = capturasConexoesSemCabecalho.includes(captura);
  if (conexaoSemCabecalho) return null;

  const corDoFundo =
    captura === "fila" || captura === "conversa"
      ? "#ffffff"
      : captura === "contatos-07-02" || captura === "conexoes--acesso-da-ia--p4"
        ? "#060606"
        : captura === "seguranca--ativando-a-verificacao--p2"
          ? "#3f3f3f"
          : capturaEscura
            ? "#202020"
            : "#9e9e9e";

  return (
    <div
      aria-hidden="true"
      className="absolute top-0 left-0 z-10 flex items-center overflow-hidden pl-[1%]"
      style={{
        top: adminComAvisos
          ? "9.5%"
          : captura.startsWith("conexoes--")
            ? "5.2%"
            : "0",
        width: "14%",
        height: "6.2%",
        backgroundColor: corDoFundo,
      }}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="max-h-[68%] w-auto max-w-[92%] object-contain" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={capturaEscura ? "/curso/clientix-logo-dark.svg" : "/curso/clientix-logo.svg"}
          alt=""
          className="max-h-[68%] w-auto max-w-[92%] object-contain"
        />
      )}
    </div>
  );
}

function NomeDemonstrativoNaCaptura({ captura }: { captura: Captura }) {
  if (captura !== "conversa") return null;

  return (
    <div
      aria-hidden="true"
      className="absolute z-10 flex items-center overflow-hidden bg-[#fffefa] font-sans text-[#1b1a16]"
      style={{
        left: "22.3%",
        top: "48.3%",
        width: "11.5%",
        height: "3.3%",
        fontSize: "clamp(5px, 0.9vw, 13px)",
      }}
    >
      Rafael Bravik
    </div>
  );
}

function NomeSistemaNaCaptura({
  captura,
  ampliada = false,
}: {
  captura: Captura;
  ampliada?: boolean;
}) {
  const capturaDeNome =
    captura === "admin-marca--conhecendo-a-tela--p1" ||
    captura === "admin-marca--conhecendo-a-tela--p2";
  const capturaDePreviaDoLogo = captura === "admin-marca--conhecendo-a-tela--p3";
  const capturaDePreviaDoLogoEIcone =
    captura === "admin-marca--logo-e-icone--p1" ||
    captura === "admin-marca--logo-e-icone--p2" ||
    captura === "admin-marca--logo-e-icone--p3";

  if (!capturaDeNome && !capturaDePreviaDoLogo && !capturaDePreviaDoLogoEIcone) {
    return null;
  }

  const tamanhoDaFonte = ampliada
    ? "clamp(5px, calc(min(96vw, 147.2vh, 1440px) * 0.00972222), 14px)"
    : "clamp(5px, 1cqw, 14px)";
  const estiloDaPrevia = {
    top: capturaDePreviaDoLogoEIcone ? "65.3%" : "74.7%",
    width: "12%",
    height: "2.3%",
    fontSize: tamanhoDaFonte,
    lineHeight: 1.43,
  };

  if (capturaDePreviaDoLogo || capturaDePreviaDoLogoEIcone) {
    const posicaoLogoClaro = capturaDePreviaDoLogoEIcone ? "26.6%" : "26.4%";
    const posicaoLogoEscuro = capturaDePreviaDoLogoEIcone ? "52.2%" : "51.7%";

    return (
      <>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-[2] flex items-center justify-center overflow-hidden whitespace-nowrap bg-white font-sans font-bold text-black"
          style={{ ...estiloDaPrevia, left: posicaoLogoClaro }}
        >
          {NOME_DA_MARCA_DO_CURSO}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-[2] flex items-center justify-center overflow-hidden whitespace-nowrap bg-[#1c1a16] font-sans font-bold text-white"
          style={{ ...estiloDaPrevia, left: posicaoLogoEscuro }}
        >
          {NOME_DA_MARCA_DO_CURSO}
        </div>
      </>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-[2] flex items-center overflow-hidden whitespace-nowrap bg-[#faf9f6] font-sans font-normal text-text-muted"
      style={{
        left: "21.2%",
        top: "27.9%",
        width: "15%",
        height: "2.3%",
        fontSize: tamanhoDaFonte,
        lineHeight: 1.43,
      }}
    >
      {NOME_DA_MARCA_DO_CURSO}
    </div>
  );
}

function IconeDoAppNaCaptura({ captura }: { captura: Captura }) {
  const capturaDeLogoEIcone =
    captura === "admin-marca--logo-e-icone--p1" ||
    captura === "admin-marca--logo-e-icone--p2" ||
    captura === "admin-marca--logo-e-icone--p3";
  if (!capturaDeLogoEIcone && captura !== "admin-marca--conhecendo-a-tela--p3") {
    return null;
  }

  return (
    <Image
      src="/curso/clientix-icon.svg"
      alt=""
      aria-hidden="true"
      width={2000}
      height={2000}
      unoptimized
      className="pointer-events-none absolute z-[2] object-contain"
      style={{
        left: "20.6%",
        top: capturaDeLogoEIcone ? "79.8%" : "89.1%",
        width: "1.7%",
        height: "2.7%",
      }}
    />
  );
}

function CapturaDoSistema({
  captura,
  alvo,
  capturaAnotada = false,
  logoUrl,
  t,
  aoAmpliar,
  simulando = false,
  aoClicarNoAlvo,
  aoClicarForaDoAlvo,
}: {
  captura: Captura;
  alvo: Alvo;
  capturaAnotada?: boolean;
  logoUrl: string | null;
  t: (texto: string) => string;
  aoAmpliar: (captura: Captura) => void;
  simulando?: boolean;
  aoClicarNoAlvo?: () => void;
  aoClicarForaDoAlvo?: () => void;
}) {
  const imagem = CAMINHOS_DAS_CAPTURAS[captura];
  const area = AREAS_DESTAQUE[alvo];
  const mostrarDestaque = !capturaAnotada && alvo !== "captura-inteira";
  const regiaoDeClique = simulando ? imagem.clicar : undefined;
  const estiloDaRegiaoDeClique = regiaoDeClique
    ? {
        left: `${((regiaoDeClique.x - 4) / imagem.largura) * 100}%`,
        top: `${((regiaoDeClique.y - 4) / imagem.altura) * 100}%`,
        width: `${((regiaoDeClique.w + 8) / imagem.largura) * 100}%`,
        height: `${((regiaoDeClique.h + 8) / imagem.altura) * 100}%`,
      }
    : undefined;

  return (
    <figure
      className="relative m-0 overflow-hidden rounded-xl border border-[#39372f] bg-white shadow-[0_16px_40px_rgba(0,0,0,0.3)]"
      style={{ containerType: "inline-size" }}
      onClick={
        regiaoDeClique
          ? (event) => {
              if (!(event.target instanceof Element && event.target.closest("[data-regiao-correta]"))) {
                aoClicarForaDoAlvo?.();
              }
            }
          : undefined
      }
    >
      <Image
        src={imagem.src}
        alt={
          simulando
            ? t("Captura do sistema para praticar esta etapa.")
            : capturaAnotada
              ? t("Captura do sistema com marcações da demonstração.")
              : t("Captura do sistema com a área em destaque.")
        }
        width={imagem.largura}
        height={imagem.altura}
        className="block h-auto w-full"
      />
      <NomeSistemaNaCaptura captura={captura} />
      <IconeDoAppNaCaptura captura={captura} />
      {imagem.anotacao && !simulando ? (
        <Image
          src={imagem.anotacao}
          alt=""
          aria-hidden="true"
          width={imagem.largura}
          height={imagem.altura}
          className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
        />
      ) : null}
      <MarcaNaCaptura captura={captura} logoUrl={logoUrl} />
      <NomeDemonstrativoNaCaptura captura={captura} />
      {!simulando && mostrarDestaque ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-20 rounded-md border-2 border-[#f18a42] shadow-[0_0_0_9999px_rgba(14,13,10,0.18)]"
          style={area}
        >
          <span className="absolute -top-3 -left-3 grid size-6 place-items-center rounded-full border-2 border-[#1b1914] bg-[#f18a42] text-[11px] font-bold text-[#1d1711] shadow-sm">
            1
          </span>
        </div>
      ) : null}
      {regiaoDeClique ? (
        <button
          type="button"
          data-regiao-correta
          aria-label={t("Avançar clicando no ponto marcado")}
          onClick={(event) => {
            event.stopPropagation();
            aoClicarNoAlvo?.();
          }}
          className="absolute z-30 cursor-pointer rounded-md border-2 border-[#f18a42] bg-[#f18a42]/15 shadow-[0_0_0_4px_rgba(241,138,66,0.22)] animate-pulse focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f18a42]"
          style={estiloDaRegiaoDeClique}
        />
      ) : null}
      {!simulando ? (
        <button
          type="button"
          aria-label={t("Ampliar captura")}
          onClick={() => aoAmpliar(captura)}
          className="absolute inset-0 z-10 cursor-zoom-in bg-transparent focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-accent"
        />
      ) : null}
    </figure>
  );
}

function ListaDeLegendas({ itens, t }: { itens: string[]; t: (texto: string) => string }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
      {itens.map(t).map((item, indice) => (
        <li key={item} className="inline-flex items-center gap-2 text-xs text-[#b9b5a8]">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#f18a42] text-[10px] font-bold text-[#23180f]">
            {indice + 1}
          </span>
          {item}
        </li>
      ))}
    </ul>
  );
}

function PassoDaAula({
  passo,
  numero,
  total,
  logoUrl,
  t,
  aoAmpliar,
}: {
  passo: Passo;
  numero: number;
  total: number;
  logoUrl: string | null;
  t: (texto: string) => string;
  aoAmpliar: (captura: Captura) => void;
}) {
  return (
    <section className="grid grid-cols-[3.1rem_minmax(0,1fr)] gap-x-4 border-b border-[#343229] py-8 last:border-b-0 sm:grid-cols-[4rem_minmax(0,1fr)] sm:gap-x-6">
      <div className="pt-0.5 font-mono text-2xl leading-none text-[#8eaa82] sm:text-3xl">
        {String(numero).padStart(2, "0")}
      </div>
      <div className="min-w-0">
        <p className="font-mono text-[10px] tracking-[0.16em] text-[#777469] uppercase">
          {t("Passo")} {numero} {t("de")} {total}
        </p>
        <h2 className="mt-2 text-lg font-semibold tracking-tight text-[#f2f0e9] sm:text-xl">
          {t(passo.titulo)}
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-[#c4c0b4] sm:text-[15px] sm:leading-7">
          {t(passo.texto)}
        </p>
        {passo.captura ? (
          <div className="mt-5">
            <CapturaDoSistema
              captura={passo.captura}
              alvo={passo.alvo ?? "captura-inteira"}
              capturaAnotada={passo.capturaAnotada}
              logoUrl={logoUrl}
              t={t}
              aoAmpliar={aoAmpliar}
            />
            {passo.legendas?.length ? <ListaDeLegendas itens={passo.legendas} t={t} /> : null}
            <p className="mt-2 text-[11px] text-[#777469]">{t("Clique na foto para ampliar")}</p>
          </div>
        ) : passo.alvoTexto ? (
          <div className="mt-5 flex items-center gap-3 rounded-lg border border-[#343229] bg-[#1c1b16] px-4 py-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#303b2d] font-mono text-xs text-[#a7c49c]">
              {numero}
            </span>
            <div>
              <p className="font-mono text-[9px] tracking-[0.14em] text-[#777469] uppercase">
                {t("Na tela")}
              </p>
              <p className="mt-1 text-sm font-medium text-[#e8e5dc]">{t(passo.alvoTexto)}</p>
            </div>
          </div>
        ) : null}
        {passo.dica ? (
          <aside className="mt-4 rounded-lg border border-[#554126] bg-[#302719] px-4 py-3 text-sm leading-6 text-[#d2c7b0]">
            <strong className="text-[#efb35b]">{t("Dica:")}</strong> {t(passo.dica)}
          </aside>
        ) : null}
      </div>
    </section>
  );
}

/** As capturas de cobrança vieram do curso de referência e descrevem outro fluxo. */
function AvisoDeCobrancaDoCurso({ modulo }: { modulo: string | null }) {
  const t = useT();
  if (modulo !== "/app/settings/billing" && modulo !== "/admin/cobranca") return null;
  const empresa = modulo === "/app/settings/billing";
  return (
    <aside
      role="note"
      className="mt-4 max-w-3xl rounded-lg border border-[#5a482d] bg-[#302719] px-4 py-3 text-xs leading-5 text-[#e5d2ae]"
    >
      <p>
        {empresa
          ? t(
              "As imagens abaixo são do material de referência. Nesta versão, a assinatura Cloud é administrada pelo proprietário em /owner. A empresa ainda não troca de plano, cartão ou cancela pelo portal.",
            )
          : t(
              "As imagens abaixo são do material de referência. A cobrança de licenças pertence ao Vendor e fica em /admin/billing. Os pagamentos são registrados manualmente. A assinatura Cloud por empresa é administrada em /owner.",
            )}
      </p>
      <p className="mt-2 flex flex-wrap gap-3">
        <Link className="underline" href="/owner">
          {t("Abrir painel do proprietário")}
        </Link>
        {!empresa && (
          <Link className="underline" href="/admin/billing">
            {t("Abrir cobrança do Vendor")}
          </Link>
        )}
      </p>
    </aside>
  );
}

export function CursoClient() {
  const marca = useMarcaDaInstalacao();
  const t = useT();
  const idioma = useIdioma();
  const aplicarIdioma = useAplicarIdioma();
  const buscaRef = useRef<HTMLInputElement>(null);
  const [busca, setBusca] = useState("");
  const [aulaId, setAulaId] = useState<string | null>(null);
  const [moduloAberto, setModuloAberto] = useState<string | null>(null);
  const [modo, setModo] = useState<"ler" | "simular">("ler");
  const [passoSimulador, setPassoSimulador] = useState(0);
  const [erroSimulador, setErroSimulador] = useState(false);
  const [menuMovel, setMenuMovel] = useState(false);
  const [capturaAmpliada, setCapturaAmpliada] = useState<Captura | null>(null);
  const [concluidas, setConcluidas] = useState<Set<string>>(() => new Set());
  const marcaDoProduto = marcaEhADoProduto({ name: marca.name, logoUrl: marca.logoUrl });
  const aula = TODAS_AS_AULAS.find((item) => item.id === aulaId) ?? null;
  const moduloAtivo = moduloDaAula(aulaId);
  const moduloAtual = moduloAtivo ?? moduloAberto;
  const materialDeCobranca = moduloAtual === "/app/settings/billing" || moduloAtual === "/admin/cobranca";
  const aulasDoModulo = moduloAtivo ? (AULAS_POR_MODULO[moduloAtivo] ?? AULAS) : AULAS;
  const moduloDaPagina = MODULOS_CURSO.find((item) => item.href === moduloAtual) ?? null;
  const aulasDaPagina = moduloDaPagina ? (AULAS_POR_MODULO[moduloDaPagina.href] ?? []) : [];
  const indiceAula = aula ? aulasDoModulo.findIndex((item) => item.id === aula.id) : -1;
  const passoSimulado = aula?.passos[passoSimulador];
  const regiaoDeCliqueDoPasso = passoSimulado?.captura
    ? CAMINHOS_DAS_CAPTURAS[passoSimulado.captura].clicar
    : undefined;
  const aulaTemCapturas = aula?.passos.some((passo) => passo.captura) ?? false;
  const passosFiltrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    if (!termo) return TODAS_AS_AULAS;
    return TODAS_AS_AULAS.filter((item) =>
      [item.titulo, item.resumo, ...item.passos.map((passo) => passo.titulo)]
        .join(" ")
        .toLocaleLowerCase("pt-BR")
        .includes(termo),
    );
  }, [busca]);
  const capturaModal = capturaAmpliada ? CAMINHOS_DAS_CAPTURAS[capturaAmpliada] : null;

  useEffect(() => {
    function atalho(event: KeyboardEvent) {
      const alvo = event.target;
      const digitando = alvo instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(alvo.tagName);
      if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !digitando) {
        event.preventDefault();
        buscaRef.current?.focus();
      }
      if (event.key === "Escape") {
        if (capturaAmpliada) setCapturaAmpliada(null);
        else if (document.activeElement === buscaRef.current) {
          setBusca("");
          buscaRef.current?.blur();
        }
      }
    }
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, [capturaAmpliada]);

  function abrirAula(id: string, simulando = false) {
    window.scrollTo({ top: 0, behavior: "instant" });
    setBusca("");
    setAulaId(id);
    setModuloAberto(moduloDaAula(id));
    setModo(simulando ? "simular" : "ler");
    setPassoSimulador(0);
    setErroSimulador(false);
    setMenuMovel(false);
  }

  function abrirModulo(href: string) {
    window.scrollTo({ top: 0, behavior: "instant" });
    setBusca("");
    setAulaId(null);
    setModuloAberto(href);
    setModo("ler");
    setPassoSimulador(0);
    setErroSimulador(false);
    setMenuMovel(false);
  }

  function voltarInicio() {
    window.scrollTo({ top: 0, behavior: "instant" });
    setAulaId(null);
    setModuloAberto(null);
    setModo("ler");
    setPassoSimulador(0);
    setErroSimulador(false);
    setMenuMovel(false);
  }

  function alternarModulo(href: string) {
    const abrir = moduloAberto !== href;
    setModuloAberto(abrir ? href : null);
    if (abrir && href !== moduloAtivo) {
      abrirModulo(href);
    }
  }

  function avancarSimulador() {
    if (!aula) return;
    setErroSimulador(false);
    if (passoSimulador < aula.passos.length - 1) {
      setPassoSimulador((atual) => atual + 1);
    } else {
      setModo("ler");
      setPassoSimulador(0);
    }
  }

  function voltarPassoSimulador() {
    setErroSimulador(false);
    setPassoSimulador((atual) => Math.max(0, atual - 1));
  }

  const aulaAnterior = indiceAula > 0 ? aulasDoModulo[indiceAula - 1] : null;
  const aulaSeguinte = indiceAula >= 0 ? aulasDoModulo[indiceAula + 1] : null;

  return (
    <div className="min-h-screen bg-[#15140f] text-[#f2f0e9] lg:flex">
      {menuMovel ? (
        <button
          type="button"
          aria-label={t("Fechar navegação do curso")}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setMenuMovel(false)}
        />
      ) : null}
      <aside
        aria-label={t("Navegação da central de aprendizagem")}
        className={[
          "fixed inset-y-0 left-0 z-40 flex w-[min(88vw,17rem)] flex-col border-r border-[#302e27] bg-[#1c1b16] transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:w-[13rem] lg:shrink-0 lg:translate-x-0",
          menuMovel ? "translate-x-0" : "-translate-x-full",
        ].join(" ")}
      >
        <div className="flex h-[3.15rem] items-center justify-between border-b border-[#302e27] px-4">
          <Link
            href="/curso"
            onClick={voltarInicio}
            className="flex min-w-0 items-center gap-2.5"
            aria-label={marca.name + ", " + t("central de aprendizagem")}
          >
            {marca.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={marca.logoUrl} alt="" className="max-h-7 w-auto max-w-28 object-contain" />
            ) : marcaDoProduto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/curso/clientix-logo-dark.svg"
                alt={marca.name}
                className="max-h-7 w-auto max-w-28 object-contain"
              />
            ) : (
              <span className="truncate text-sm font-semibold">{marca.name}</span>
            )}
            <span className="rounded-full bg-[#293126] px-2 py-0.5 font-mono text-[9px] tracking-wide text-[#91ab85] uppercase">
              {t("Curso")}
            </span>
          </Link>
          <button
            type="button"
            aria-label={t("Fechar navegação")}
            className="grid size-8 place-items-center rounded-md text-[#aaa698] hover:bg-[#292821] lg:hidden"
            onClick={() => setMenuMovel(false)}
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
          <p className="px-1.5 text-[9px] font-semibold tracking-[0.16em] text-[#706e64] uppercase">
            {t("Histórias na tela")}
          </p>
          <button
            type="button"
            onClick={voltarInicio}
            className={[
              "mt-1 flex w-full items-center gap-2 rounded-md px-1.5 py-2 text-left text-xs",
              aula
                ? "text-[#a9a598] hover:bg-[#292821]"
                : "font-medium text-[#e8e5dc] hover:bg-[#292821]",
            ].join(" ")}
          >
            <span className="min-w-0 flex-1">{marca.name + t(" em ação")}</span>
          </button>

          {CURSO_MENU.map((grupo) => {
            const itens = grupo.itens;
            return (
              <div key={grupo.id} className="mt-3">
                <p className="px-1.5 text-[9px] font-semibold tracking-[0.16em] text-[#706e64] uppercase">
                  {t(grupo.label)}
                </p>
                <div className="mt-1 space-y-0.5">
                  {itens.map((destino) => {
                    const aulasDestino = AULAS_POR_MODULO[destino.href];
                    const selecionado = aulasDestino !== undefined;
                    const aulasVisiveis = aulasDestino
                      ? passosFiltrados.filter((itemAula) =>
                          aulasDestino.some((aulaDoModulo) => aulaDoModulo.id === itemAula.id),
                        )
                      : [];
                    const expandido = moduloAberto === destino.href;
                    const ativo =
                      expandido || (selecionado && moduloAtivo === destino.href && aula !== null);
                    const idSubmenu = `curso-menu-${destino.href.replaceAll("/", "-")}`;
                    return (
                      <div key={destino.href}>
                        <button
                          type="button"
                          aria-expanded={expandido}
                          aria-controls={idSubmenu}
                          aria-current={moduloAtual === destino.href ? "page" : undefined}
                          className={[
                            "flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-xs transition-colors",
                            ativo
                              ? "bg-[#303b2d] font-medium text-[#a7c49c]"
                              : "text-[#a19e92] hover:bg-[#292821] hover:text-[#e8e5dc]",
                          ].join(" ")}
                          onClick={() => alternarModulo(destino.href)}
                        >
                          <span aria-hidden="true" className="size-3.5 shrink-0" />
                          <span className="min-w-0 flex-1 truncate">{t(destino.label)}</span>
                          {aulasDestino ? (
                            <span className="shrink-0 font-mono text-[9px] text-[#91ab85]">
                              {aulasDestino.length} {t("lições")}
                            </span>
                          ) : null}
                          <CaretRight
                            aria-hidden="true"
                            className={[
                              "size-3 shrink-0 transition-transform",
                              expandido ? "rotate-90" : "",
                            ].join(" ")}
                          />
                        </button>
                        <div
                          id={idSubmenu}
                          className={[
                            "ml-2.5 border-l border-[#343229] pl-2",
                            expandido ? "block" : "hidden",
                          ].join(" ")}
                        >
                          {aulasDestino ? (
                            <>
                              {aulasVisiveis.map((itemAula, indice) => (
                                <button
                                  type="button"
                                  key={itemAula.id}
                                  onClick={() => abrirAula(itemAula.id)}
                                  className={[
                                    "my-0.5 block w-full rounded-md px-2 py-1.5 text-left text-[10px] leading-[1.4] transition-colors",
                                    aulaId === itemAula.id
                                      ? "font-semibold text-[#f0eee7]"
                                      : "text-[#aaa698] hover:bg-[#292821] hover:text-[#f0eee7]",
                                  ].join(" ")}
                                >
                                  {indice + 1 < 10
                                    ? String(indice + 1).padStart(2, "0") + "  "
                                    : ""}
                                  {t(itemAula.titulo)}
                                </button>
                              ))}
                              {busca && aulasVisiveis.length === 0 ? (
                                <p className="px-2 py-2 text-[10px] text-[#777469]">
                                  {t("Nenhuma lição encontrada.")}
                                </p>
                              ) : null}
                            </>
                          ) : (
                            <p className="px-2 py-2 text-[10px] leading-4 text-[#777469]">
                              {t("As lições deste módulo serão adicionadas depois.")}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {grupo.hub ? (
                  <p className="mt-1 px-1.5 py-1 text-[10px] text-[#777469]">
                    {t(grupo.hub.label)}
                  </p>
                ) : null}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-[#302e27] p-3">
          <div className="rounded-lg border border-[#3b4837] bg-[#252c22] p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#e8e5dc]">
              <BookOpen aria-hidden="true" className="size-4 text-[#9ab48e]" />
              {t("Trilhas de atendimento")}
            </div>
            <p className="mt-1.5 text-[10px] leading-4 text-[#aaa698]">
              {MODULOS_CURSO.length} {t("módulos")} · {TODAS_AS_AULAS.length} {t("lições")} ·{" "}
              {TOTAL_PASSOS} {t("passos")}
            </p>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-[3.15rem] items-center gap-3 border-b border-[#302e27] bg-[#15140f]/95 px-3 backdrop-blur sm:px-5 lg:px-8">
          <button
            type="button"
            aria-label={t("Abrir módulos do curso")}
            className="grid size-8 shrink-0 place-items-center rounded-md border border-[#38362e] bg-[#1d1c17] text-[#aaa698] lg:hidden"
            onClick={() => setMenuMovel(true)}
          >
            <ListChecks aria-hidden="true" className="size-4" />
          </button>
          <div className="relative max-w-[28rem] min-w-0 flex-1">
            <MagnifyingGlass
              aria-hidden="true"
              className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#777469]"
            />
            <input
              ref={buscaRef}
              type="search"
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder={t("Buscar no curso (ex.: transferir conversa)")}
              aria-label={t("Buscar no curso")}
              className="h-9 w-full rounded-md border border-[#38362e] bg-[#1d1c17] pr-10 pl-9 text-xs text-[#eeece4] outline-hidden placeholder:text-[#777469] focus:border-[#829c77]"
            />
            <kbd className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border border-[#38362e] px-1.5 py-0.5 font-mono text-[9px] text-[#777469]">
              /
            </kbd>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {(["pt-BR", "es"] as Idioma[]).map((codigo) => (
              <button
                type="button"
                key={codigo}
                aria-pressed={idioma === codigo}
                onClick={() => aplicarIdioma(codigo)}
                className={[
                  "rounded-md px-2 py-1.5 text-[10px]",
                  idioma === codigo
                    ? "bg-[#292821] font-semibold text-[#e8e5dc]"
                    : "text-[#888579] hover:text-[#e8e5dc]",
                ].join(" ")}
              >
                {codigo === "pt-BR" ? "PT" : "ES"}
              </button>
            ))}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1120px] px-4 pt-6 pb-14 sm:px-6 sm:pt-8 lg:px-10 lg:pt-9">
          {aula ? (
            <article>
              <div className="mx-auto max-w-[990px]">
                <div className="mb-5 flex flex-wrap items-center gap-2 text-[11px] text-[#8b887d]">
                  <button type="button" onClick={voltarInicio} className="hover:text-[#e8e5dc]">
                    {t("Início")}
                  </button>
                  <CaretRight aria-hidden="true" className="size-3" />
                  <span>
                    {t(MODULOS_CURSO.find((item) => item.href === moduloAtivo)?.titulo ?? "Inbox")}
                  </span>
                  <CaretRight aria-hidden="true" className="size-3" />
                  <span>
                    {t("Lição")} {indiceAula + 1} {t("de")} {aulasDoModulo.length}
                  </span>
                </div>
                <h1 className="max-w-4xl text-3xl leading-tight font-semibold tracking-tight text-[#f4f2ec] sm:text-4xl">
                  {t(aula.titulo)}
                </h1>
                <p className="mt-3 max-w-3xl text-sm leading-6 text-[#b9b5a8] sm:text-base sm:leading-7">
                  {t(aula.resumo)}
                </p>
                <AvisoDeCobrancaDoCurso modulo={moduloAtivo} />
                {moduloAtivo === "/app/tasks/planos" ? (
                  <p
                    role="note"
                    className="mt-4 max-w-3xl rounded-lg border border-[#5a482d] bg-[#302719] px-4 py-3 text-xs leading-5 text-[#e5d2ae]"
                  >
                    {t(
                      "Material de referência: a tela de Planos de tarefa e a ação de automação mostradas nas imagens ainda não estão disponíveis no CRM desta versão.",
                    )}
                  </p>
                ) : null}
                <div className="mt-4 inline-flex rounded-lg border border-[#3b392f] bg-[#1c1b16] p-1">
                  <button
                    type="button"
                    aria-pressed={modo === "ler"}
                    onClick={() => setModo("ler")}
                    className={[
                      "rounded-md px-3 py-1.5 text-xs font-medium",
                      modo === "ler" ? "bg-[#97b58c] text-[#172016]" : "text-[#b9b5a8]",
                    ].join(" ")}
                  >
                    {t("Ler")}
                  </button>
                  {!materialDeCobranca && <button
                    type="button"
                    aria-pressed={modo === "simular"}
                    onClick={() => {
                      setModo("simular");
                      setPassoSimulador(0);
                      setErroSimulador(false);
                    }}
                    className={[
                      "rounded-md px-3 py-1.5 text-xs font-medium",
                      modo === "simular" ? "bg-[#97b58c] text-[#172016]" : "text-[#b9b5a8]",
                    ].join(" ")}
                  >
                    {t("Simular")}
                  </button>}
                </div>
              </div>

              {modo === "ler" ? (
                <div className="mx-auto mt-7 max-w-[990px]">
                  {aula.passos.map((passo, indice) => (
                    <PassoDaAula
                      key={passo.titulo}
                      passo={passo}
                      numero={indice + 1}
                      total={aula.passos.length}
                      logoUrl={marca.logoUrl}
                      t={t}
                      aoAmpliar={setCapturaAmpliada}
                    />
                  ))}
                </div>
              ) : (
                <section className="mx-auto mt-7 max-w-[990px] rounded-xl border border-[#38362e] bg-[#1c1b16] p-4 sm:p-6">
                  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.16em] text-[#858174] uppercase">
                        {t("Prática guiada")} · {passoSimulador + 1} {t("de")} {aula.passos.length}
                      </p>
                      <h2 className="mt-2 text-lg font-semibold text-[#efede5]">
                        {t(aula.passos[passoSimulador]?.titulo ?? "")}
                      </h2>
                      <p className="mt-2 max-w-3xl text-sm leading-6 text-[#b9b5a8]">
                        {t(aula.passos[passoSimulador]?.texto ?? "")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModo("ler")}
                      className="rounded-lg border border-[#403e35] px-3 py-2 text-xs text-[#cbc7bb] hover:bg-[#292821]"
                    >
                      {t("Voltar para a leitura")}
                    </button>
                  </div>
                  {passoSimulado?.captura ? (
                    <>
                      <CapturaDoSistema
                        captura={passoSimulado.captura}
                        alvo={passoSimulado.alvo ?? "captura-inteira"}
                        capturaAnotada={passoSimulado.capturaAnotada}
                        logoUrl={marca.logoUrl}
                        t={t}
                        aoAmpliar={setCapturaAmpliada}
                        simulando
                        aoClicarNoAlvo={avancarSimulador}
                        aoClicarForaDoAlvo={() => setErroSimulador(true)}
                      />
                      <p role="status" className="mt-3 min-h-5 text-xs text-[#898679]">
                        {erroSimulador
                          ? t("Ainda não é aí. Procure o ponto piscando na tela.")
                          : regiaoDeCliqueDoPasso
                            ? t("Clique no ponto piscando para avançar, ou use Pular.")
                            : t("Esta etapa não tem um ponto para clicar. Use Continuar.")}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {passoSimulador > 0 ? (
                          <button
                            type="button"
                            onClick={voltarPassoSimulador}
                            className="rounded-lg border border-[#403e35] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#292821]"
                          >
                            {t("Etapa anterior")}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={avancarSimulador}
                          className="rounded-lg bg-[#97b58c] px-4 py-2.5 text-xs font-semibold text-[#172016] hover:bg-[#a7c49c]"
                        >
                          {regiaoDeCliqueDoPasso ? t("Pular") : t("Continuar")}
                          <ArrowRight aria-hidden="true" className="ml-2 inline size-3.5" />
                        </button>
                      </div>
                    </>
                  ) : passoSimulado ? (
                    <div className="rounded-lg border border-[#3b4837] bg-[#252c22] p-4 sm:p-5">
                      <p className="font-mono text-[9px] tracking-[0.16em] text-[#91ab85] uppercase">
                        {t("Ponto para encontrar na tela")}
                      </p>
                      <p className="mt-2 text-base font-semibold text-[#eeeae1]">
                        {t(passoSimulado.alvoTexto ?? "Área indicada nesta etapa")}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-[#b9b5a8]">
                        {t(
                          "Localize esse ponto na tela do sistema e avance depois de conferir a explicação.",
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={avancarSimulador}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#97b58c] px-4 py-2.5 text-xs font-semibold text-[#172016] hover:bg-[#a7c49c]"
                      >
                        {t("Avançar etapa")}
                        <ArrowRight aria-hidden="true" className="size-3.5" />
                      </button>
                    </div>
                  ) : null}
                </section>
              )}

              <section className="mx-auto mt-8 max-w-[990px] border-t border-[#343229] pt-6">
                <h2 className="text-lg font-semibold text-[#eeeae1]">
                  {t(materialDeCobranca ? "Continue a lição" : "Pronto para praticar?")}
                </h2>
                {!materialDeCobranca && <p className="mt-2 text-sm text-[#aaa698]">
                  {t(
                    aulaTemCapturas
                      ? "Refaça esta lição no simulador: clique nos lugares certos, como faria no sistema."
                      : "Refaça esta lição no simulador: localize cada ponto indicado e avance pelas etapas.",
                  )}
                </p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  {!materialDeCobranca && <button
                    type="button"
                    onClick={() => {
                      setModo("simular");
                      setPassoSimulador(0);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#97b58c] px-4 py-2.5 text-xs font-semibold text-[#172016] hover:bg-[#a7c49c]"
                  >
                    <Play aria-hidden="true" className="size-3.5" />
                    {t("Treinar no simulador")}
                  </button>}
                  <button
                    type="button"
                    aria-pressed={concluidas.has(aula.id)}
                    onClick={() =>
                      setConcluidas((atual) => {
                        const prox = new Set(atual);
                        if (prox.has(aula.id)) prox.delete(aula.id);
                        else prox.add(aula.id);
                        return prox;
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-lg border border-[#403e35] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                  >
                    <CheckCircle
                      aria-hidden="true"
                      className={[
                        "size-4",
                        concluidas.has(aula.id) ? "text-[#a7c49c]" : "text-[#858174]",
                      ].join(" ")}
                    />
                    {concluidas.has(aula.id) ? t("Concluída") : t("Marcar como concluída")}
                  </button>
                </div>
                {aulaSeguinte ? (
                  <button
                    type="button"
                    onClick={() => abrirAula(aulaSeguinte.id)}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                  >
                    {t("Próxima:")} {t(aulaSeguinte.titulo)}
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </button>
                ) : aulaAnterior ? (
                  <button
                    type="button"
                    onClick={() => abrirAula(aulaAnterior.id)}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                  >
                    {t("Voltar para:")} {t(aulaAnterior.titulo)}
                  </button>
                ) : null}
              </section>
            </article>
          ) : moduloDaPagina ? (
            <section className="mx-auto max-w-[990px]">
              <div className="mb-6 text-[11px] text-[#8b887d]">
                <button type="button" onClick={voltarInicio} className="hover:text-[#e8e5dc]">
                  {t("Início")}
                </button>
                <CaretRight aria-hidden="true" className="mx-1 inline size-3" />
                <span>{t(moduloDaPagina.categoria)}</span>
              </div>
              <h1 className="text-3xl leading-tight font-semibold tracking-tight text-[#f4f2ec] sm:text-4xl">
                {t(moduloDaPagina.titulo)}
              </h1>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-[#b9b5a8] sm:text-base sm:leading-7">
                {t(moduloDaPagina.resumo)}
              </p>
              <AvisoDeCobrancaDoCurso modulo={moduloDaPagina.href} />
              {moduloDaPagina.href === "/app/tasks/planos" ? (
                <p
                  role="note"
                  className="mt-4 max-w-3xl rounded-lg border border-[#5a482d] bg-[#302719] px-4 py-3 text-xs leading-5 text-[#e5d2ae]"
                >
                  {t(
                    "Material de referência: a tela de Planos de tarefa e a ação de automação mostradas nas imagens ainda não estão disponíveis no CRM desta versão.",
                  )}
                </p>
              ) : null}
              <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {aulasDaPagina.map((itemAula, indice) => (
                  <button
                    key={itemAula.id}
                    type="button"
                    onClick={() => abrirAula(itemAula.id)}
                    className="group flex min-h-[168px] flex-col rounded-xl border border-[#343229] bg-[#1c1b16] p-4 text-left transition hover:border-[#596b52] hover:bg-[#201f19]"
                  >
                    <span className="font-mono text-[9px] tracking-[0.14em] text-[#777469] uppercase">
                      {t("Lição")} {indice + 1}
                    </span>
                    <span className="mt-2 text-sm font-semibold text-[#eeeae1]">
                      {t(itemAula.titulo)}
                    </span>
                    <span className="mt-2 text-xs leading-5 text-[#aaa698]">
                      {t(itemAula.resumo)}
                    </span>
                    <span className="mt-auto flex justify-between gap-3 pt-4 text-[10px] text-[#898679]">
                      <span>
                        {itemAula.passos.length} {t("passos")}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#b9b5a8] group-hover:text-[#a7c49c]">
                        {t("Ler ou simular")}
                        <ArrowRight aria-hidden="true" className="size-3" />
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <div className="mx-auto max-w-[990px]">
              <section className="grid items-center gap-8 py-5 md:grid-cols-[1fr_0.92fr] md:py-8">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.16em] text-[#777469] uppercase">
                    {t("Curso guiado")} · {MODULOS_CURSO.length} {t("módulos")} · {TODAS_AS_AULAS.length} {t("lições")} · {TOTAL_PASSOS.toLocaleString("pt-BR")} {t("passos ilustrados")}
                  </p>
                  <h1 className="mt-3 text-4xl leading-[1.1] font-semibold tracking-tight text-[#f4f2ec] sm:text-5xl">
                    {t("Aprenda o")} {marca.name}
                    <br />
                    {t("tela por tela.")}
                  </h1>
                  <p className="mt-4 max-w-xl text-sm leading-6 text-[#b9b5a8] sm:text-base sm:leading-7">
                    {t(
                      "Cada lição explica uma rotina da tela e destaca os pontos importantes. Leia no seu ritmo ou percorra as etapas no simulador antes de atender um cliente.",
                    )}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => abrirAula(AULAS[0]!.id)}
                      className="rounded-lg bg-[#97b58c] px-4 py-2.5 text-xs font-semibold text-[#172016] hover:bg-[#a7c49c]"
                    >
                      {t("Começar pela Inbox")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirAula(AULAS_RADAR[0]!.id)}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar o Radar")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/agenda")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar a Agenda")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/kanban")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Funis")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/campaigns")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Campanhas")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/contacts")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Contatos")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/companies")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Empresas")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/people")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Pessoas")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/tasks")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Tarefas")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/tasks/planos")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Planos de tarefa")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/calls")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Chamadas")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/products")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Produtos")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/imports")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Importações")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/proposals")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Propostas")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/comandas")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Comandas")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/settings/tenant/pipelines")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Etapas do funil")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirModulo("/app/ai/agents")}
                      className="rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Explorar Agentes")}
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirAula(AULAS[0]!.id, true)}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#403e35] bg-[#1c1b16] px-4 py-2.5 text-xs font-semibold text-[#e2dfd6] hover:bg-[#24231d]"
                    >
                      {t("Abrir o simulador")}
                    </button>
                  </div>
                </div>
                <div>
                  <CapturaDoSistema
                    captura="fila"
                    alvo="lista"
                    logoUrl={marca.logoUrl}
                    t={t}
                    aoAmpliar={setCapturaAmpliada}
                  />
                </div>
              </section>

              <section className="mt-2 rounded-xl border border-[#343229] bg-[#1c1b16] p-4 sm:p-5">
                <p className="font-mono text-[9px] tracking-[0.16em] text-[#777469] uppercase">
                  {t("Histórias na tela")}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-[#eeece4]">
                  {marca.name + t(" em ação")}
                </h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-[#aaa698]">
                  {t(
                    "Percorra as lições completas de Atendimento, CRM, Agentes de IA, Canais, Análise, Configurações e Administração da plataforma.",
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => abrirAula(AULAS[0]!.id)}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#c9c5b9] hover:text-white"
                >
                  {t("Escolher uma história")}{" "}
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </button>
              </section>

              <section className="mt-6 grid gap-4 md:grid-cols-3">
                {[
                  {
                    titulo: t("O menu é o sistema"),
                    texto:
                      t("À esquerda estão os mesmos grupos e nomes que você vê no Clientix. Clique numa tela para aprender sobre ela."),
                  },
                  {
                    titulo: t("Ler ou simular"),
                    texto:
                      t("No modo Ler, cada passo explica o que observar. No Simulador, siga o ponto piscando ou use Continuar e Pular para avançar pelas etapas."),
                  },
                  {
                    titulo: t("Busque qualquer dúvida"),
                    texto:
                      t("Digite na busca o que você quer fazer, como “transferir conversa” ou “nota interna”."),
                  },
                ].map((item) => (
                  <div key={item.titulo} className="border-t-2 border-[#8fa985] pt-3">
                    <h3 className="text-sm font-semibold text-[#e8e5dc]">{item.titulo}</h3>
                    <p className="mt-1.5 text-xs leading-5 text-[#aaa698]">{item.texto}</p>
                  </div>
                ))}
              </section>

              <section className="mt-7 pb-5">
                <h2 className="mb-3 text-lg font-semibold text-[#eeeae1]">{t("Módulos")}</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {MODULOS_CURSO.map((modulo) => {
                    const aulas = AULAS_POR_MODULO[modulo.href] ?? [];
                    const passos = aulas.reduce(
                      (total, aulaDoModulo) => total + aulaDoModulo.passos.length,
                      0,
                    );
                    return (
                      <button
                        type="button"
                        key={modulo.href}
                        onClick={() => abrirModulo(modulo.href)}
                        className="group flex min-h-[190px] flex-col rounded-xl border border-[#343229] bg-[#1c1b16] p-4 text-left transition hover:border-[#596b52] hover:bg-[#201f19] sm:p-5"
                      >
                        <span className="font-mono text-[9px] tracking-[0.14em] text-[#777469] uppercase">
                          {t(modulo.categoria)}
                        </span>
                        <span className="mt-2 text-base font-semibold text-[#eeeae1]">
                          {t(modulo.titulo)}
                        </span>
                        <span className="mt-2 text-sm leading-6 text-[#aaa698]">
                          {t(modulo.resumo)}
                        </span>
                        <span className="mt-auto flex justify-between gap-4 pt-4 text-[10px] text-[#898679]">
                          <span>
                            {aulas.length} {t("lições")}
                          </span>
                          <span>
                            {passos} {t("passos")}
                          </span>
                        </span>
                        <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#a7c49c]">
                          {t("Abrir")} {t(modulo.titulo)}
                          <ArrowRight
                            aria-hidden="true"
                            className="size-3.5 transition-transform group-hover:translate-x-0.5"
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          <footer className="mx-auto mt-8 max-w-[990px] border-t border-[#302e27] pt-4 text-[10px] leading-5 text-[#777469]">
            {t("Material de aprendizagem do sistema. As capturas mostram dados demonstrativos.")}
          </footer>
        </main>
      </div>

      {capturaModal && capturaAmpliada ? (
        <div
          role="presentation"
          className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-3 sm:p-6"
          onClick={() => setCapturaAmpliada(null)}
        >
          <button
            type="button"
            aria-label={t("Fechar captura ampliada")}
            className="absolute top-3 right-3 z-10 grid size-10 place-items-center rounded-full border border-white/20 bg-black/40 text-white hover:bg-black/70"
            onClick={() => setCapturaAmpliada(null)}
          >
            <X aria-hidden="true" className="size-5" />
          </button>
          <div
            className="relative max-h-full max-w-full overflow-hidden rounded-lg bg-white"
            onClick={(event) => event.stopPropagation()}
          >
            <Image
              src={capturaModal.src}
              alt={t("Captura ampliada do sistema")}
              width={capturaModal.largura}
              height={capturaModal.altura}
              className="max-h-[92vh] w-auto max-w-[96vw] object-contain"
            />
            <NomeSistemaNaCaptura captura={capturaAmpliada} ampliada />
            <IconeDoAppNaCaptura captura={capturaAmpliada} />
            {capturaModal.anotacao ? (
              <Image
                src={capturaModal.anotacao}
                alt=""
                aria-hidden="true"
                width={capturaModal.largura}
                height={capturaModal.altura}
                className="pointer-events-none absolute inset-0 z-[5] h-full w-full object-contain"
              />
            ) : null}
            <MarcaNaCaptura captura={capturaAmpliada} logoUrl={marca.logoUrl} />
            <NomeDemonstrativoNaCaptura captura={capturaAmpliada} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
