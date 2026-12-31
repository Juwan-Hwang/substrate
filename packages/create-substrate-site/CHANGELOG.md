# create-substrate-site

## 0.2.0-canary.0

### Minor Changes

- c3b74de: - site: new `@substrate-platform/site/security` — `buildCsp`, `createSecurityHeaders`, `nextHeaders()`: one audited CSP + hardening headers (COOP, CORP, Origin-Agent-Cluster, HSTS, opt-in cross-origin isolation, report-only mode) instead of hand-copied blocks.
  - site: new `@substrate-platform/site/seo` — `createSitemap`, `createRobots` (optional AI-training opt-out), JSON-LD builders (`websiteJsonLd`, `personJsonLd`, `articleJsonLd`, `breadcrumbJsonLd`) and XSS-safe `serializeJsonLd`.
  - config: new `@substrate-platform/config/env` — `defineEnv()` validates exactly the variables enabled features need (format-checked with zod 4) and returns a frozen typed object; `validateEnv()` now reports malformed values (e.g. `AUTH_SECRET` shorter than 32 chars) and uses the same table.
  - create-substrate-site: generated projects use `nextHeaders()` and ship `sitemap.ts`, `robots.ts` and article JSON-LD.
- 053a76f: New `substrate add <feature>` command (also `create-substrate-site add`): idempotently adds `health`, `vitals`, `i18n` or `seo` to an existing site, writing the route/component files and the matching `@substrate-platform/*` dependency with the site's existing version spec. Supports `--force`, `--dry-run` and `--cwd`. Programmatic API: `addFeature()`.

### Patch Changes

- a1352c7: Fixes found while raising coverage to 90%+:
  
  - db: the Turso read-replica guard could be bypassed by leading SQL comments or `WITH … DELETE/INSERT/UPDATE` CTEs; `batch()` now forwards the transaction mode.
  - site: OTLP header parsing no longer truncates values containing `=` (e.g. base64 Basic auth).
  - create-substrate-site: the generated `lib/logs.ts` header is now rewritten for the new site instead of keeping the template blurb.
- 8a27131: Security hardening.
  
  - auth: session cookies are now signed with a key derived from the admin secret (or a new dedicated `sessionSecret` option) instead of the raw password. Existing sessions are invalidated once on upgrade.
  - auth: `extractClientIp` no longer trusts spoofable forwarding headers by default; it auto-detects Cloudflare Workers and Vercel, or honours `trustProxy: true` / `proxyHeader`.
  - auth: `createDevelopmentIdentityProvider` never grants access in production or for proxied requests.
  - auth: in-memory rate limiter memory is bounded (`maxKeys`), session tokens with a future `iat` are rejected, `SameSite=None` cookies always carry `Secure`, logout honours `secureCookie`/`sameSite`, and auth responses are `Cache-Control: no-store`.
  - edge: Turnstile verification fails closed on network errors, timeouts, non-2xx responses and oversized tokens, supports `expectedHostname`/`expectedAction`, works when `process` is undefined, and `turnstileMiddleware` is now exported. The Redis rate limiter no longer undercounts concurrent requests.
  - create-substrate-site: the generated CSP no longer uses `'strict-dynamic'` without nonces, which blocked Next.js bootstrap scripts.
  - site/contracts: `SiteIdentity` gains optional `description` and `locale`; `createMetadata` now emits `description`, `applicationName`, Open Graph `siteName`/`url`/`locale` and a Twitter card, and fails fast on a relative `url`.
