/**
 * GET /api/v1/health — Supabase, Redis e WAHA respondem?
 *
 * ─── Por que cada check diz a CAUSA, e não só "down" ─────────────────────────
 * A versão anterior devolvia `error: "fetch failed"` — a mensagem que o `fetch`
 * dá para causas opostas. Com ela, produção passou semanas indistinguível entre
 * "o endereço configurado não existe" e "o serviço caiu", e a leitura que
 * prevaleceu foi a segunda: o dono reiniciava, toda vez, um container que nunca
 * havia caído (medido: `restarts=0`). Um diagnóstico que não separa configuração
 * de disponibilidade manda metade das pessoas para o lugar errado — e sempre a
 * mesma metade, porque "o serviço caiu" é a hipótese que não acusa quem
 * configurou.
 *
 * `reason` é a classificação (ver `lib/net/alcance`), e é o que basta para saber
 * ONDE mexer.
 *
 * ─── Por que o ENDEREÇO só sai autenticado ───────────────────────────────────
 * Esta rota é pública — é o que permite um monitor externo bater nela. O endereço
 * do Redis e do WAHA é superfície de ataque: publicá-lo entrega a quem varre a
 * internet o alvo exato de dois serviços que falam com o WhatsApp do cliente.
 * Então `target` só sai com `?verbose=1` mais o mesmo segredo interno dos crons:
 * quem opera o sistema vê para onde ele tentou ir; quem só passa na frente, não.
 */
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/lib/env";
import { alvoDe, classificarFalhaDeAlcance, type FalhaDeAlcance } from "@/lib/net/alcance";
import { validarConfigRedisRest } from "@/lib/redis-config";
import { urlDoSupabaseNoServidor } from "@/lib/supabase/url-do-servidor";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type CheckStatus = "ok" | "degraded" | "down";
/** Alcance diz se houve resposta HTTP; identidade confirma o protocolo do serviço. */
type Alcance = "reachable" | "unreachable" | "unknown";
type Identidade = "verified" | "rejected" | "unknown";
/** Credencial é independente do alcance: um 401 pode vir do serviço correto. */
type Credencial = "accepted" | "rejected" | "unknown" | "not_required";
/** Readiness exige resposta semântica válida de uma dependência configurada. */
type Readiness = "ready" | "not_ready" | "unknown" | "not_configured" | "not_applicable";

/** Por que o check não passou. `credencial_recusada` é o 401/403 — chegamos lá, e fomos barrados. */
type MotivoDeFalha =
  | FalhaDeAlcance
  | "projeto_indisponivel"
  | "credencial_recusada"
  | "permissao_recusada"
  | "resposta_inesperada"
  | "nao_configurado"
  | "configuracao_invalida";

type Check = {
  status: CheckStatus;
  latency_ms: number;
  reachability: Alcance;
  identity: Identidade;
  credentials: Credencial;
  readiness: Readiness;
  error?: string;
  reason?: MotivoDeFalha;
  /** Protocolo + host + porta que tentamos. Só com `?verbose=1` autenticado. */
  target?: string;
};

const TIMEOUT_MS = 3_000;

function check(
  status: CheckStatus,
  latency_ms: number,
  extras: Partial<Omit<Check, "status" | "latency_ms">> = {},
): Check {
  return {
    status,
    latency_ms,
    reachability: "unknown",
    identity: "unknown",
    credentials: "unknown",
    readiness: status === "degraded" ? "not_configured" : "not_ready",
    ...extras,
  };
}

function jsonContentType(value: string | null): boolean {
  return Boolean(value && /^application\/(?:[a-z0-9.+-]*\+)?json(?:\s*;|$)/i.test(value));
}

async function corpoJson(res: Response): Promise<unknown | null> {
  if (!jsonContentType(res.headers.get("content-type"))) return null;
  const texto = await withTimeout(res.text());
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    return null;
  }
}

function objeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

async function withTimeout<T>(p: Promise<T>, ms = TIMEOUT_MS): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms),
    ),
  ]);
}

/** Chegamos ao serviço, ele respondeu, e a resposta não serve. */
function motivoDoStatusHttp(status: number): MotivoDeFalha {
  return status === 401 || status === 403 ? "credencial_recusada" : "resposta_inesperada";
}

function indisponibilidadeDoProjeto(status: number, texto: string): boolean {
  if (status === 522) return true;
  if (status < 500 || status >= 600) return false;

  let body: unknown;
  try {
    body = JSON.parse(texto) as unknown;
  } catch {
    body = null;
  }

  if (objeto(body) && typeof body.code === "string" && /^PGRST\d{3}$/.test(body.code)) {
    return body.code === "PGRST002";
  }

  const mensagem = objeto(body) && typeof body.message === "string" ? body.message : texto;
  return /could not query the database for the schema cache|schema cache (?:is )?unavailable|failed to (?:build|load|query) (?:the )?schema cache/i.test(
    mensagem,
  );
}

function detalheIndisponibilidadeDoProjeto(): string {
  return "projeto_indisponivel: o PostgREST não conseguiu consultar o cache do schema. Verifique o estado do projeto Supabase no painel de operação.";
}

async function checkSupabase(): Promise<Check> {
  const t0 = Date.now();
  // A sonda pergunta ao MESMO endereço que o app usa para falar com o banco, e
  // não ao público: com `SUPABASE_SERVER_URL` (#1082) preenchida, uma instalação
  // com Kong privado não tem REST publicado — a URL pública daria `down` com o
  // CRM inteiro funcionando ao lado. Sem a variável, é a pública, como sempre.
  const url = urlDoSupabaseNoServidor(env.SUPABASE_SERVER_URL, env.NEXT_PUBLIC_SUPABASE_URL);
  try {
    // Ping REST leve com anon key. Redirects ficam visíveis para o check em vez
    // de levar a sonda a uma tela de login que possa devolver HTML 200.
    const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const res = await withTimeout(
      // `organizations` é tenant-aware e sua policy chama helpers cuja execução
      // é negada a `anon`. A sonda não precisa ler tenants: usa a tabela singleton
      // da instância, sem policy de leitura, para validar o PostgREST sem cruzar
      // a fronteira de RLS do produto.
      fetch(`${url}/rest/v1/system_version?select=id&limit=1`, {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          // O SCHEMA VAI EXPLÍCITO, como o resto do app faz.
          //
          // Este `fetch` é cru, então ele cai no schema DEFAULT do PostgREST —
          // o primeiro da lista "Exposed schemas" do projeto. Que esse default
          // seja `public` é costume de projeto novo, não garantia do Supabase:
          // num projeto que já servia outra aplicação (schema próprio primeiro
          // na lista), o ping procurava `<outro>.organizations`, levava
          // `404 PGRST205` e o check declarava o banco `down` — com o CRM
          // atendendo normalmente ao lado.
          //
          // Não é falso alarme de menos importância: `update.sh` termina em
          // `wait_app_healthy`, e sair diferente de zero é o sinal que o
          // `agent.sh` usa para REVERTER a imagem. Uma atualização boa era
          // desfeita por uma configuração de painel que o CRM não controla.
          //
          // Nenhum client do CRM declara `db.schema` (`lib/supabase/*.ts`), e o
          // default do supabase-js é `public` — então é `public` que o app
          // usa de verdade, e é o que esta sonda tem de perguntar para estar
          // medindo o mesmo banco que o app enxerga.
          "Accept-Profile": "public",
        },
        cache: "no-store",
        redirect: "manual",
      }),
    );
    if (res.status === 401 || res.status === 403) {
      // O status já prova que o serviço respondeu. Se o corpo falhar, isso não
      // deve apagar a evidência HTTP nem converter a recusa em falha de alcance.
      let body: unknown | null = null;
      try {
        body = await corpoJson(res);
      } catch {
        body = null;
      }
      const erroPostgrest = objeto(body) && typeof body.code === "string" && /^PGRST\d{3}$/.test(body.code);
      const erroPermissaoBanco = objeto(body) && body.code === "42501";
      return check("down", Date.now() - t0, {
        reachability: "reachable",
        identity: erroPostgrest || erroPermissaoBanco ? "verified" : "unknown",
        // SQLSTATE 42501 prova que o JWT chegou ao Postgres e foi recusado pela
        // permissão/RLS da consulta. Isso não é uma credencial inválida.
        credentials: erroPermissaoBanco ? "accepted" : res.status === 401 ? "rejected" : "unknown",
        readiness: "not_ready",
        error: `http_${res.status}`,
        reason: erroPermissaoBanco ? "permissao_recusada" : "credencial_recusada",
        target: alvoDe(url),
      });
    }
    if (res.status === 522) {
      return check("down", Date.now() - t0, {
        reachability: "reachable",
        error: detalheIndisponibilidadeDoProjeto(),
        reason: "projeto_indisponivel",
        target: alvoDe(url),
      });
    }

    if (res.status >= 500 && res.status < 600) {
      // O status HTTP foi observado. Uma falha ao ler o corpo não pode
      // reclassificá-lo como timeout de conexão; mantém-se o diagnóstico HTTP.
      let texto: string;
      try {
        texto = await withTimeout(res.text());
      } catch {
        return check("down", Date.now() - t0, {
          reachability: "reachable",
          error: `http_${res.status}`,
          reason: "resposta_inesperada",
          target: alvoDe(url),
        });
      }

      const indisponivel = indisponibilidadeDoProjeto(res.status, texto);
      return check("down", Date.now() - t0, {
        reachability: "reachable",
        error: indisponivel ? detalheIndisponibilidadeDoProjeto() : `http_${res.status}`,
        reason: indisponivel ? "projeto_indisponivel" : "resposta_inesperada",
        target: alvoDe(url),
      });
    }

    if (res.status !== 200) {
      return check("down", Date.now() - t0, {
        reachability: "reachable",
        error: `http_${res.status}`,
        reason: motivoDoStatusHttp(res.status),
        target: alvoDe(url),
      });
    }

    let body: unknown | null;
    try {
      body = await corpoJson(res);
    } catch (e) {
      const causa = classificarFalhaDeAlcance(e);
      return check("down", Date.now() - t0, {
        reachability: "reachable",
        identity: "unknown",
        error: e instanceof Error ? e.message : String(e),
        reason: causa === "indeterminada" ? "resposta_inesperada" : causa,
        target: alvoDe(url),
      });
    }
    const contentRange = res.headers.get("content-range")?.trim() ?? "";
    // PostgREST inclui Content-Range em respostas de recursos, inclusive quando
    // RLS ou uma tabela recém-instalada não deixa linhas visíveis (`*/0`). A
    // forma da lista sozinha não identifica o serviço: qualquer proxy pode
    // responder `[]` com 200.
    const rangePostgrestValido = /^(?:\*|\d+-\d+)\/(?:\*|\d+)$/.test(contentRange);
    const respostaPostgrest =
      rangePostgrestValido &&
      Array.isArray(body) &&
      body.every((item) => objeto(item) && Number.isSafeInteger(item.id));
    if (!respostaPostgrest) {
      return check("down", Date.now() - t0, {
        reachability: "reachable",
        identity: "rejected",
        error: "resposta_inesperada",
        reason: "resposta_inesperada",
        target: alvoDe(url),
      });
    }
    return check("ok", Date.now() - t0, {
      reachability: "reachable",
      identity: "verified",
      credentials: "accepted",
      readiness: "ready",
      target: alvoDe(url),
    });
  } catch (e) {
    return check("down", Date.now() - t0, {
      reachability: "unreachable",
      readiness: "not_ready",
      error: e instanceof Error ? e.message : String(e),
      reason: classificarFalhaDeAlcance(e),
      target: alvoDe(url),
    });
  }
}

async function checkRedis(): Promise<Check> {
  const t0 = Date.now();
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;

  /**
   * A FORMA do valor vem antes da ida à rede, e o motivo é o que quem opera faz
   * a seguir.
   *
   * Um `.env` com as aspas sobrando (`URL="https://srh:80"`) hoje chega até o
   * `fetch`, falha, e o `reason` que sai é o de alcance — indistinguível do
   * contêiner do Redis realmente parado. As duas leituras mandam o operador
   * para lugares opostos: uma para reiniciar um serviço que está de pé, a outra
   * para o editor. `configuracao_invalida` separa as duas SEM ida à rede.
   *
   * Só "não configurado" segue `degraded`: é integração que ninguém contratou.
   * Configurado errado é `down` — o produto conta com o Redis e não o tem.
   *
   * O texto continua carregando o endereço de propósito: `semAlvo()` o redige
   * para quem não tem o segredo interno, e quem tem precisa ver QUAL valor está
   * malformado — dizer só "inválido" sem dizer qual não conserta nada.
   */
  const config = validarConfigRedisRest(url, token);
  if (!config.ok) {
    if (config.reason === "nao_configurado") {
      return check("degraded", 0, {
        error: "not_configured",
        reason: "nao_configurado",
        readiness: "not_configured",
      });
    }
    return check("down", 0, {
      error: `configuracao_invalida: UPSTASH_REDIS_REST_URL=${url}`,
      reason: "configuracao_invalida",
      target: alvoDe(url),
    });
  }
  try {
    // Protocolo REST do Upstash (compatível com serverless-redis-http): comando no
    // corpo via POST na raiz. NÃO existe GET /ping — daria 404 no SRH self-host.
    const res = await withTimeout(
      fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(["PING"]),
        cache: "no-store",
        redirect: "manual",
      }),
    );
    if (!res.ok) {
      return check("down", Date.now() - t0, {
        reachability: "reachable",
        credentials: res.status === 401 ? "rejected" : "unknown",
        error: `http_${res.status}`,
        reason: motivoDoStatusHttp(res.status),
        target: alvoDe(url),
      });
    }
    const body = await corpoJson(res);
    if (!objeto(body) || body.result !== "PONG") {
      return check("down", Date.now() - t0, {
        reachability: "reachable",
        identity: "rejected",
        error: "resposta_inesperada",
        reason: "resposta_inesperada",
        target: alvoDe(url),
      });
    }
    return check("ok", Date.now() - t0, {
      reachability: "reachable",
      identity: "verified",
      credentials: "accepted",
      readiness: "ready",
      target: alvoDe(url),
    });
  } catch (e) {
    return check("down", Date.now() - t0, {
      reachability: "unreachable",
      readiness: "not_ready",
      error: e instanceof Error ? e.message : String(e),
      reason: classificarFalhaDeAlcance(e),
      target: alvoDe(url),
    });
  }
}

async function checkWaha(): Promise<Check> {
  const t0 = Date.now();
  if (env.CLIENTIX_RUNTIME_ROLE === "vendor") {
    return check("ok", 0, { readiness: "not_applicable" });
  }
  const base = env.WAHA_API_BASE_URL;
  if (!base) {
    return check("degraded", 0, {
      error: "not_configured",
      reason: "nao_configurado",
      readiness: "not_configured",
    });
  }
  try {
    // /api/server/status identifica o contrato WAHA sem depender de haver uma
    // sessão WhatsApp pareada. /api/sessions pode legitimamente ser `[]` numa
    // instalação nova, portanto não basta para provar identidade semântica.
    const res = await withTimeout(
      fetch(`${base.replace(/\/$/, "")}/api/server/status`, {
        headers: env.WAHA_API_KEY ? { "X-Api-Key": env.WAHA_API_KEY } : {},
        cache: "no-store",
        redirect: "manual",
      }),
    );
    if (!res.ok) {
      return check("down", Date.now() - t0, {
        reachability: "reachable",
        credentials: res.status === 401 ? "rejected" : "unknown",
        error: `http_${res.status}`,
        reason: motivoDoStatusHttp(res.status),
        target: alvoDe(base),
      });
    }
    const body = await corpoJson(res);
    const respostaWaha =
      objeto(body) &&
      Number.isSafeInteger(body.startTimestamp) &&
      (body.startTimestamp as number) > 0 &&
      typeof body.uptime === "number" &&
      Number.isFinite(body.uptime) &&
      body.uptime >= 0;
    if (!respostaWaha) {
      return check("down", Date.now() - t0, {
        reachability: "reachable",
        identity: "rejected",
        error: "resposta_inesperada",
        reason: "resposta_inesperada",
        target: alvoDe(base),
      });
    }
    return check("ok", Date.now() - t0, {
      reachability: "reachable",
      identity: "verified",
      credentials: env.WAHA_API_KEY ? "accepted" : "not_required",
      readiness: "ready",
      target: alvoDe(base),
    });
  } catch (e) {
    return check("down", Date.now() - t0, {
      reachability: "unreachable",
      readiness: "not_ready",
      error: e instanceof Error ? e.message : String(e),
      reason: classificarFalhaDeAlcance(e),
      target: alvoDe(base),
    });
  }
}

/**
 * O segredo interno dos crons também abre o modo verboso. Mesmo contrato de
 * `/api/v1/system/agent`: Bearer, comparação em tempo constante, e segredo vazio
 * nunca vira credencial válida.
 */
function segredoInternoConfere(req: NextRequest): boolean {
  const auth = req.headers.get("authorization") ?? "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice("Bearer ".length).trim() : "";
  const fornecido = bearer || (req.headers.get("x-cron-secret")?.trim() ?? "");
  if (!fornecido) return false;
  const aceitos = [env.INTERNAL_CRON_SECRET, env.INTERNAL_SECRET].filter(Boolean);
  return aceitos.some((esperado) => {
    const a = Buffer.from(fornecido);
    const b = Buffer.from(esperado);
    // timingSafeEqual LANÇA se os tamanhos diferirem.
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

/**
 * Sem o segredo, o endereço não sai — nem pelo `target`, nem pelo `error`.
 *
 * O `target` sempre foi escondido de propósito: esta rota é PÚBLICA (o `GET` não
 * exige nada; o segredo interno só destrava o `?verbose=1`), e o cabeçalho deste
 * arquivo chama o endereço de WAHA e Redis do cliente de superfície de ataque.
 * Mas o `error` saía cru ao lado dele, e ele carrega o mesmo endereço numa das
 * formas mais comuns de configuração errada.
 *
 * Medido, com valores que passam pelo Zod de `lib/env.ts` — porque só
 * `NEXT_PUBLIC_SUPABASE_URL` é `.url()` (linha 69); `WAHA_API_BASE_URL` (140) e
 * `UPSTASH_REDIS_REST_URL` (155) são `required()` puro, sem validação de forma:
 *
 *   "redis-interno.hostgator-vps.com"
 *     -> e.message = "Failed to parse URL from redis-interno.hostgator-vps.com"
 *   `"https://redis-interno.hostgator-vps.com"`  (aspas sobrando no .env)
 *     -> e.message = "Failed to parse URL from \"https://redis-interno...\""
 *
 * Ou seja: exatamente os dois serviços cujo endereço a rota esconde por decisão
 * escrita, e exatamente a instalação self-host que erra o `.env` — o caso já
 * catalogado nesta casa como ".env sem aspas". O `error` publicava pela porta
 * que a redação do `target` fechou.
 *
 * Contra-exemplo medido, para o escopo ficar honesto: um endereço com esquema
 * válido e host inalcançável devolve `"fetch failed"`, e o host mora em
 * `e.cause`, que esta rota nunca devolveu. O vazamento é da forma MALFORMADA,
 * não de toda falha — e é por isso que a troca é de redação, não de remoção.
 *
 * O que NÃO se perde: `reason` (`classificarFalhaDeAlcance`) continua saindo
 * inteiro, então quem monitora de fora segue distinguindo dns, recusa, tempo
 * esgotado e credencial recusada. E quem tem o segredo continua vendo o texto
 * original, porque `verbose=1` não passa por aqui.
 */
function semAlvo(check: Check): Check {
  const { target: _oculto, error, ...resto } = check;
  return error === undefined ? resto : { ...resto, error: "erro_ao_consultar" };
}

export async function GET(req: NextRequest) {
  const [supabase, redis, waha] = await Promise.all([
    checkSupabase(),
    checkRedis(),
    checkWaha(),
  ]);

  const verboso = req.nextUrl.searchParams.get("verbose") === "1" && segredoInternoConfere(req);
  const filtrar = verboso ? (c: Check) => c : semAlvo;
  const checks = { supabase: filtrar(supabase), redis: filtrar(redis), waha: filtrar(waha) };

  const anyDown = Object.values(checks).some((c) => c.status === "down");
  const anyDegraded = Object.values(checks).some((c) => c.status === "degraded");
  const status: "healthy" | "degraded" | "unhealthy" = anyDown
    ? "unhealthy"
    : anyDegraded
      ? "degraded"
      : "healthy";

  const httpStatus = status === "unhealthy" ? 503 : 200;

  return NextResponse.json(
    {
      data: {
        status,
        // APP_VERSION é injetada no build da imagem (ARG no Dockerfile) e vale
        // "1.2.3" numa release, ou o SHA curto fora de tag.
        //
        // Antes isto era `process.env.npm_package_version ?? "0.1.0"`, e a
        // variável só existe quando o processo nasce de um `npm`/`pnpm run`. O
        // CMD da imagem é `node server.js`: TODA instalação do mundo reportava
        // "0.1.0". Um campo que responde o valor errado com confiança é pior que
        // um campo ausente — ele desliga a pergunta em vez de deixá-la aberta.
        // Por isso o fallback agora é "desconhecido", e não um número plausível.
        version: process.env.APP_VERSION || "desconhecido",
        timestamp: new Date().toISOString(),
        checks,
      },
    },
    { status: httpStatus },
  );
}
