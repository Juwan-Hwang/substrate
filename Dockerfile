# syntax=docker/dockerfile:1.7
# ────────────────────────────────────────────────────────────────────────
#  Substrate — Next.js 16 on Bun
#  Multi-stage build:  builder → runner
# ────────────────────────────────────────────────────────────────────────
# Bun 1.5 (pinned to the repo's packageManager major.minor).
#
# This Dockerfile builds the primary web application from the Substrate
# monorepo. Set APP_DIR to choose which site to build (default:
# examples/minimal-site).
FROM oven/bun:1.5 AS base

# ── Stage 1 · Builder ───────────────────────────────────────────────────
#  Install the whole workspace (Bun links per-workspace node_modules/.bin,
#  so copying only the root node_modules loses `next`), then let Turbo build
#  the chosen app together with every workspace package it depends on —
#  package dist/ folders are not in the build context.
FROM base AS builder
WORKDIR /app
# git: site builds read commit dates for sitemap lastmod / content metadata.
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# The site to build — override with --build-arg APP_DIR=examples/my-site
ARG APP_DIR=examples/minimal-site

COPY . .
# --ignore-scripts: skip the repo's git-hook installer (no .git in context).
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --ignore-scripts
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
RUN bunx turbo run build --filter="./${APP_DIR}..." \
 && mkdir -p "$APP_DIR/public"

# ── Stage 3 · Runner ────────────────────────────────────────────────────
FROM base AS runner

ARG APP_VERSION=0.1.0
ARG REVISION
ARG CREATED
ARG APP_DIR=examples/minimal-site

LABEL org.opencontainers.image.title="Substrate Site" \
      org.opencontainers.image.description="Substrate — Next.js 16 web application on Bun" \
      org.opencontainers.image.source="https://github.com/Juwan-Hwang/substrate" \
      org.opencontainers.image.documentation="https://github.com/Juwan-Hwang/substrate" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.authors="Juwan-Hwang" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${REVISION}" \
      org.opencontainers.image.created="${CREATED}" \
      org.opencontainers.image.base.name="docker.io/oven/bun:1.5"

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Non-root user — oven/bun:1 ships as root.
RUN groupadd --system --gid 1001 bunjs \
 && useradd  --system --uid 1001 --gid 1001 --no-create-home --shell /usr/sbin/nologin bunjs

# Runtime: Next's standalone output — only the traced server files and the
# node_modules they need — plus the static assets it does not copy itself.
COPY --from=builder --chown=bunjs:bunjs /app/$APP_DIR/.next/standalone ./
COPY --from=builder --chown=bunjs:bunjs /app/$APP_DIR/.next/static     ./$APP_DIR/.next/static
COPY --from=builder --chown=bunjs:bunjs /app/$APP_DIR/public           ./$APP_DIR/public

USER bunjs
EXPOSE 3000

# The standalone server honours $PORT and $HOSTNAME.
WORKDIR /app/$APP_DIR
CMD ["bun", "server.js"]
