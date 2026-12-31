# @substrate-platform/config

## 0.2.0-canary.16

## 0.2.0-canary.15

### Minor Changes

- c3b74de: - site: new `@substrate-platform/site/security` — `buildCsp`, `createSecurityHeaders`, `nextHeaders()`: one audited CSP + hardening headers (COOP, CORP, Origin-Agent-Cluster, HSTS, opt-in cross-origin isolation, report-only mode) instead of hand-copied blocks.
  - site: new `@substrate-platform/site/seo` — `createSitemap`, `createRobots` (optional AI-training opt-out), JSON-LD builders (`websiteJsonLd`, `personJsonLd`, `articleJsonLd`, `breadcrumbJsonLd`) and XSS-safe `serializeJsonLd`.
  - config: new `@substrate-platform/config/env` — `defineEnv()` validates exactly the variables enabled features need (format-checked with zod 4) and returns a frozen typed object; `validateEnv()` now reports malformed values (e.g. `AUTH_SECRET` shorter than 32 chars) and uses the same table.
  - create-substrate-site: generated projects use `nextHeaders()` and ship `sitemap.ts`, `robots.ts` and article JSON-LD.
