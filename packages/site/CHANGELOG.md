# @substrate-platform/site

## 0.2.0-canary.16

### Patch Changes

- 247e925: **Breaking:** `initSentry` and `createPostHog` moved from the main entry to `@substrate-platform/observability/integrations`. Turbopack resolves every `import()` it sees, so importing the barrel (which `@substrate-platform/site` does for OTel) failed the build of any app without the optional `@sentry/nextjs` / `posthog-node` peers. `@substrate-platform/site` now imports `startOTEL` from the `/otel` subpath.
- Updated dependencies [247e925]
  - @substrate-platform/observability@0.2.0-canary.16
  - @substrate-platform/config@0.2.0-canary.16
  - @substrate-platform/contracts@0.2.0-canary.16
  - @substrate-platform/ui@0.2.0-canary.16

## 0.2.0-canary.15

### Minor Changes

- 8a27131: Security hardening.
  
  - auth: session cookies are now signed with a key derived from the admin secret (or a new dedicated `sessionSecret` option) instead of the raw password. Existing sessions are invalidated once on upgrade.
  - auth: `extractClientIp` no longer trusts spoofable forwarding headers by default; it auto-detects Cloudflare Workers and Vercel, or honours `trustProxy: true` / `proxyHeader`.
  - auth: `createDevelopmentIdentityProvider` never grants access in production or for proxied requests.
  - auth: in-memory rate limiter memory is bounded (`maxKeys`), session tokens with a future `iat` are rejected, `SameSite=None` cookies always carry `Secure`, logout honours `secureCookie`/`sameSite`, and auth responses are `Cache-Control: no-store`.
  - edge: Turnstile verification fails closed on network errors, timeouts, non-2xx responses and oversized tokens, supports `expectedHostname`/`expectedAction`, works when `process` is undefined, and `turnstileMiddleware` is now exported. The Redis rate limiter no longer undercounts concurrent requests.
  - create-substrate-site: the generated CSP no longer uses `'strict-dynamic'` without nonces, which blocked Next.js bootstrap scripts.
  - site/contracts: `SiteIdentity` gains optional `description` and `locale`; `createMetadata` now emits `description`, `applicationName`, Open Graph `siteName`/`url`/`locale` and a Twitter card, and fails fast on a relative `url`.
- c3b74de: - site: new `@substrate-platform/site/security` — `buildCsp`, `createSecurityHeaders`, `nextHeaders()`: one audited CSP + hardening headers (COOP, CORP, Origin-Agent-Cluster, HSTS, opt-in cross-origin isolation, report-only mode) instead of hand-copied blocks.
  - site: new `@substrate-platform/site/seo` — `createSitemap`, `createRobots` (optional AI-training opt-out), JSON-LD builders (`websiteJsonLd`, `personJsonLd`, `articleJsonLd`, `breadcrumbJsonLd`) and XSS-safe `serializeJsonLd`.
  - config: new `@substrate-platform/config/env` — `defineEnv()` validates exactly the variables enabled features need (format-checked with zod 4) and returns a frozen typed object; `validateEnv()` now reports malformed values (e.g. `AUTH_SECRET` shorter than 32 chars) and uses the same table.
  - create-substrate-site: generated projects use `nextHeaders()` and ship `sitemap.ts`, `robots.ts` and article JSON-LD.

### Patch Changes

- a1352c7: Fixes found while raising coverage to 90%+:
  
  - db: the Turso read-replica guard could be bypassed by leading SQL comments or `WITH … DELETE/INSERT/UPDATE` CTEs; `batch()` now forwards the transaction mode.
  - site: OTLP header parsing no longer truncates values containing `=` (e.g. base64 Basic auth).
  - create-substrate-site: the generated `lib/logs.ts` header is now rewritten for the new site instead of keeping the template blurb.
- 56341de: Quality pass.
  
  - ui: `Button` accepts every native button attribute (including `type="submit"`, `aria-*`, `data-*`) and disables itself while `busy`; `Box`/`Stack`/`GlassCard` forward div attributes; `Switch` exposes `role="switch"`, `aria-checked`, `aria-label`, `disabled`, `name` and `id`; no stray whitespace in class names; `buttonVariants` and `BoxProps` are exported.
  - graphics: `createLayoutWorker().init()` now rejects instead of hanging forever when the worker reports an error, fails to load, is re-initialised or is terminated. Tests are no longer published.
  - content: `stripXmlControlChars` also removes unpaired surrogates and U+FFFE/U+FFFF, so generated feeds are always well-formed XML.
  - site: the "Powered by Substrate" footer meets WCAG AA contrast and underlines its link, using inline styles so it renders correctly even though consumer Tailwind does not scan the package.
  - ui: `registerPaintWorklets()` no longer throws a `ReferenceError` when `CSS` is undefined (SSR, workers).
  - tokens: tertiary text raised to WCAG AA contrast (dark 0.5 alpha, light 0.6 alpha).
- 1f97f54: - **zod 4** across the platform (`zod@^4.6.7`, `@asteasolutions/zod-to-openapi@^8`, `drizzle-zod@^0.8`). Consumers using zod 3 schemas with these packages must upgrade.
  - db: schemas keep their inferred types instead of being widened to `z.ZodType`.
  - Removed unused runtime dependencies (content no longer pulls in `@vercel/og`, `velite` or `zod`; ai no longer pulls in `@ai-sdk/react` or `db`; edge no longer pulls in `db`/`zod`; graphics drops `@react-three/postprocessing`; site drops `auth`), shrinking install size for consumers.
  - Type declarations now use explicit `.js` specifiers, so every package resolves correctly under `moduleResolution: node16/nodenext` (verified with `attw`).
  - graphics exports its TSL shaders (`noiseDisplacement`, `edgeGlow`) and `GRAPH_LAYOUT_WGSL`.
- Updated dependencies [1185f53]
- Updated dependencies [56341de]
- Updated dependencies [8a27131]
- Updated dependencies [c3b74de]
- Updated dependencies [d4cf6c6]
- Updated dependencies [1f97f54]
  - @substrate-platform/observability@0.2.0-canary.15
  - @substrate-platform/ui@0.2.0-canary.15
  - @substrate-platform/contracts@0.2.0-canary.15
  - @substrate-platform/config@0.2.0-canary.15

## 0.2.0-canary.11

### Patch Changes

- Updated dependencies
  - @substrate-platform/contracts@0.2.0-canary.11
  - @substrate-platform/auth@0.2.0-canary.11
  - @substrate-platform/observability@0.2.0-canary.11
  - @substrate-platform/ui@0.2.0-canary.11

## 0.2.0-canary.10

### Patch Changes

- Updated dependencies [b33903d]
  - @substrate-platform/contracts@0.2.0-canary.10
  - @substrate-platform/auth@0.2.0-canary.10
  - @substrate-platform/observability@0.2.0-canary.10
  - @substrate-platform/ui@0.2.0-canary.10

## 0.2.0-canary.8

### Patch Changes

- 14e0a26: feat(auth): introduce @substrate-platform/auth package with dual-channel static token and HMAC session primitives, elevated identity contracts, timing-safe crypto, and Open Redirect defense
- Updated dependencies [14e0a26]
  - @substrate-platform/contracts@0.2.0-canary.8
  - @substrate-platform/auth@0.2.0-canary.8
  - @substrate-platform/observability@0.2.0-canary.8
  - @substrate-platform/ui@0.2.0-canary.8

## 0.2.0-canary.7

### Patch Changes

- 9d568dc: fix(ui,site): add idempotency guard and error suppression to registerPaintWorklets for React StrictMode
- Updated dependencies [9d568dc]
  - @substrate-platform/ui@0.2.0-canary.7

## 0.2.0-canary.6

### Patch Changes

- Updated dependencies [1b6d557]
  - @substrate-platform/ui@0.2.0-canary.6

## 0.2.0-canary.5

### Patch Changes

- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.5
  - @substrate-platform/observability@0.2.0-canary.5
  - @substrate-platform/ui@0.2.0-canary.5

## 0.2.0-canary.4

### Patch Changes

- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.4
  - @substrate-platform/observability@0.2.0-canary.4
  - @substrate-platform/ui@0.2.0-canary.4

## 0.2.0-canary.3

### Patch Changes

- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.3
  - @substrate-platform/observability@0.2.0-canary.3
  - @substrate-platform/ui@0.2.0-canary.3

## 0.1.1-canary.0

### Patch Changes

- 86be868: Reduce footer font size, opacity, and bottom padding.
