# syntax=docker/dockerfile:1
# Clientix — imagem de produção self-host (Next.js standalone).
# Build: docker build --build-arg NEXT_PUBLIC_SUPABASE_URL=... -t deskcomm-app .

# ---- deps: instala dependências (layer cacheável) ----
FROM node:22-alpine AS deps
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
COPY package.json pnpm-lock.yaml ./
COPY patches ./patches
RUN pnpm install --frozen-lockfile

# ---- build-base: fontes e dependências sem credenciais de runtime ----
FROM deps AS build-base
WORKDIR /app
# Herda o store pnpm do estágio `deps` para permitir a instalação offline e
# isolada da árvore customer sem duplicar dependências nem acessar segredos.
COPY . .

# IMAGEM GENÉRICA: os NEXT_PUBLIC_* recebem placeholders no build. Os valores
# REAIS do usuário são injetados em RUNTIME — no browser via <PublicEnvScript/>
# (window.__PUBLIC_ENV__) e no servidor via lib/env.ts (parseia process.env em
# runtime). Assim UMA imagem serve qualquer projeto Supabase, sem rebuild.
# (Segredos de runtime NUNCA entram no build — guarda de fase em lib/env.ts.)
ARG NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder-anon-key
ARG NEXT_PUBLIC_APP_URL=https://placeholder.invalid
ARG NEXT_PUBLIC_ADMIN_URL=https://placeholder.invalid
# O build do Next é faminto: o heap default do Node (~2GB) estoura. NODE_OPTIONS
# eleva pra 4GB. Isso é custo de QUEM BUILDA — o CI —, não de quem instala: o
# caminho normal do self-hoster é `docker compose pull`, e o install.sh não
# builda o app. Buildar na VPS é o override opcional de docker-compose.build.yml,
# e é lá que o requisito de RAM de build se aplica (docs/runbooks/deploy.md §4).
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_ADMIN_URL=$NEXT_PUBLIC_ADMIN_URL \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS=--max-old-space-size=4096

# Turbopack: ~4min vs ~34min do webpack num VPS. O bloco `webpack:`
# do Sentry (tree-shake + upload de sourcemap em build-time) é ignorado, mas o
# Sentry RUNTIME segue ativo (DSN hardcoded nas configs); aqui o ganho de tempo
# de build é o que importa pro leigo.

# ---- build-customer: rotas vendor e fonte do Control Plane fora do projeto Next ----
FROM build-base AS build-customer
ENV NEXT_PUBLIC_CLIENTIX_BUILD_TARGET=customer
RUN pnpm build:customer -- /app/clientix-customer-build-output

# O preparador do build Customer materializa pdfjs-dist e suas dependências no
# grafo runtime convencional, sem symlinks PNPM. O fake worker do pdf.js procura
# este arquivo ao lado do chunk server-side; copie somente esse artefato adicional
# para o standalone, sem recriar links para a árvore de staging.
RUN PDFJS_DIR=$(basename node_modules/.pnpm/pdfjs-dist@*) && \
    cp "node_modules/.pnpm/$PDFJS_DIR/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs" \
       "/app/clientix-customer-build-output/standalone/.next/server/chunks/pdf.worker.mjs"

# ---- build-customer-certification: mesmo app, trust root efêmero só de teste ----
# A chave pública é recebida apenas neste estágio e substitui o módulo de trust
# root na cópia staged. Nenhuma chave privada ou variável de override chega ao app.
FROM build-base AS build-customer-certification
ARG CLIENTIX_CERTIFICATION_KEY_ID
ARG CLIENTIX_CERTIFICATION_PUBLIC_KEY_B64
ENV NEXT_PUBLIC_CLIENTIX_BUILD_TARGET=customer
RUN pnpm build:customer-certification -- \
      --key-id "$CLIENTIX_CERTIFICATION_KEY_ID" \
      --public-key-base64 "$CLIENTIX_CERTIFICATION_PUBLIC_KEY_B64" \
      /app/clientix-customer-certification-build-output
RUN PDFJS_DIR=$(basename node_modules/.pnpm/pdfjs-dist@*) && \
    cp "node_modules/.pnpm/$PDFJS_DIR/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs" \
       "/app/clientix-customer-certification-build-output/standalone/.next/server/chunks/pdf.worker.mjs"

# ---- build-vendor: mantém a aplicação integrada de administração/licenciamento ----
FROM build-base AS build-vendor
ENV NEXT_PUBLIC_CLIENTIX_BUILD_TARGET=vendor CLIENTIX_RUNTIME_ROLE=vendor
RUN pnpm build
RUN PDFJS_DIR=$(basename node_modules/.pnpm/pdfjs-dist@*) && \
    cp -a "node_modules/pdfjs-dist" ".next/standalone/node_modules/pdfjs-dist" && \
    mkdir -p ".next/standalone/node_modules/.pnpm/$PDFJS_DIR/node_modules/@napi-rs" && \
    cp -a "node_modules/.pnpm/$PDFJS_DIR/node_modules/@napi-rs/canvas" \
          ".next/standalone/node_modules/.pnpm/$PDFJS_DIR/node_modules/@napi-rs/canvas" && \
    cp "node_modules/.pnpm/$PDFJS_DIR/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs" \
       ".next/standalone/.next/server/chunks/pdf.worker.mjs"

# ---- runtime-base: imagem slim comum aos dois artefatos ----
FROM node:22-alpine AS runtime-base
WORKDIR /app

# Procedência (doutrina de packaging, invariante 2). O CI já injeta os labels
# OCI via docker/metadata-action; estes aqui são defesa em profundidade — valem
# para qualquer build, inclusive o local de docker-compose.build.yml, que não
# passa pelo metadata-action e sem isto sairia sem origem nenhuma.
LABEL org.opencontainers.image.source="https://github.com/rafaelbravik/clientix" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.title="Clientix Agência"

# ⚠️ NADA de ARG de versão acima das camadas caras deste estágio. No BuildKit a
# própria INSTRUÇÃO `ARG` entra na chave de cache das instruções seguintes —
# mesmo sem `ENV` no meio — e `APP_VERSION` muda a cada release. Medido
# (2026-09-13, três builds do mesmo fonte): versão nova → `apk add ffmpeg`
# REEXECUTA (23–41s); mesma versão → CACHED (3s). Por isso a declaração E o uso
# descem para depois do `apk add` e do `adduser`, junto da cópia do artefato.
# KEEP_ALIVE_TIMEOUT (lido pelo `server.js` do standalone): quanto o servidor
# segura uma conexão ociosa. O padrão do Node é 5 s — MENOR que o do proxy na
# frente (Caddy reaproveita a conexão com o upstream por 2 min; Traefik, 90 s).
# Quem fecha primeiro tem de ser o proxy: se é o servidor, o proxy manda a
# próxima requisição num socket que acabou de morrer e o usuário leva 502 (o Go
# só reenvia sozinho o que é idempotente — um POST não). 125 s passa dos dois.
# O e2e sobe o servidor com o mesmo valor (`playwright.config.ts`), onde a
# mesma corrida derrubava `page.request.get` com `socket hang up`.
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1 \
    KEEP_ALIVE_TIMEOUT=125000
# ffmpeg: a derivação de vídeo (Onda 3.1) roda no processo do app — o cron
# event-log-drain executa o media_derive handler, que chama `ffmpeg` via spawn
# pra extrair áudio+frames. Sem o binário, todo vídeo recebido falha a derivação.
RUN apk add --no-cache ffmpeg
# non-root
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001
# Runtime licensing state is written by the non-root Customer process. Named
# local volumes inherit these permissions; the commercial installer mounts
# owner-managed directories at the same paths with their own restricted modes.
RUN mkdir -p /opt/clientix/state /opt/clientix/licenses \
    && chown nextjs:nodejs /opt/clientix/state /opt/clientix/licenses \
    && chmod 0750 /opt/clientix/state /opt/clientix/licenses
# A versão que /api/v1/health reporta (invariante 7). Precisa vir por ARG: a
# alternativa anterior era `process.env.npm_package_version`, que é `undefined`
# sob `CMD ["node","server.js"]` — só existe quando o processo nasce de um
# `npm`/`pnpm run`. Toda instalação do mundo reportava o fallback "0.1.0".
# Declarada AQUI, depois das camadas caras (ver acima).
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
USER nextjs
EXPOSE 3000

# ---- vendor: artefato integrado para a implantação interna do fornecedor ----
FROM runtime-base AS vendor
ARG SOURCE_HEAD=unknown
ARG SOURCE_DIRTY=true
ENV CLIENTIX_RUNTIME_ROLE=vendor
LABEL com.clientix.artifact="vendor" \
      com.clientix.release-eligible="true" \
      com.clientix.source-head="$SOURCE_HEAD" \
      com.clientix.source-dirty="$SOURCE_DIRTY" \
      com.clientix.test-trust-root="false"
COPY --from=build-vendor --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build-vendor --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build-vendor --chown=nextjs:nodejs /app/public ./public
COPY --chown=nextjs:nodejs control-plane/migrations ./vendor-tools/control-plane-migrations
COPY --chown=nextjs:nodejs distribution/vendor/control-plane-migrate.mjs ./vendor-tools/control-plane-migrate.mjs
COPY --chown=nextjs:nodejs distribution/vendor/billing-scheduler.mjs ./vendor-tools/billing-scheduler.mjs
CMD ["node", "server.js"]

# ---- customer-certification: runtime local, explicit non-release artifact ----
FROM runtime-base AS customer-certification
LABEL com.clientix.artifact="customer-certification" \
      com.clientix.release-eligible="false" \
      com.clientix.test-trust-root="true"
COPY --from=build-customer-certification --chown=nextjs:nodejs /app/clientix-customer-certification-build-output/standalone ./
COPY --from=build-customer-certification --chown=nextjs:nodejs /app/clientix-customer-certification-build-output/static ./.next/static
COPY --from=build-customer-certification --chown=nextjs:nodejs /app/clientix-customer-certification-build-output/public ./public
CMD ["node", "server.js"]

# ---- runner: imagem padrão do cliente self-host ----
FROM runtime-base AS runner
ARG SOURCE_HEAD=unknown
ARG SOURCE_DIRTY=true
LABEL com.clientix.artifact="customer-production" \
      com.clientix.release-eligible="true" \
      com.clientix.source-head="$SOURCE_HEAD" \
      com.clientix.source-dirty="$SOURCE_DIRTY" \
      com.clientix.test-trust-root="false"
# O output standalone NÃO inclui public/ nem .next/static — copiar explicitamente,
# senão CSS/JS/assets retornam 404 (app "sem estilo").
COPY --from=build-customer --chown=nextjs:nodejs /app/clientix-customer-build-output/standalone ./
COPY --from=build-customer --chown=nextjs:nodejs /app/clientix-customer-build-output/static ./.next/static
COPY --from=build-customer --chown=nextjs:nodejs /app/clientix-customer-build-output/public ./public
# server.js é o entrypoint gerado pelo output standalone.
CMD ["node", "server.js"]
