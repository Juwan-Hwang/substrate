# @substrate-platform/edge

## 0.2.0-canary.16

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

### Patch Changes

- 1f97f54: - **zod 4** across the platform (`zod@^4.6.7`, `@asteasolutions/zod-to-openapi@^8`, `drizzle-zod@^0.8`). Consumers using zod 3 schemas with these packages must upgrade.
  - db: schemas keep their inferred types instead of being widened to `z.ZodType`.
  - Removed unused runtime dependencies (content no longer pulls in `@vercel/og`, `velite` or `zod`; ai no longer pulls in `@ai-sdk/react` or `db`; edge no longer pulls in `db`/`zod`; graphics drops `@react-three/postprocessing`; site drops `auth`), shrinking install size for consumers.
  - Type declarations now use explicit `.js` specifiers, so every package resolves correctly under `moduleResolution: node16/nodenext` (verified with `attw`).
  - graphics exports its TSL shaders (`noiseDisplacement`, `edgeGlow`) and `GRAPH_LAYOUT_WGSL`.

## 0.2.0-canary.11

### Patch Changes

- Updated dependencies
  - @substrate-platform/contracts@0.2.0-canary.11
  - @substrate-platform/db@0.2.0-canary.11

## 0.2.0-canary.10

### Patch Changes

- Updated dependencies [b33903d]
  - @substrate-platform/contracts@0.2.0-canary.10
  - @substrate-platform/db@0.2.0-canary.10

## 0.2.0-canary.8

### Patch Changes

- Updated dependencies [14e0a26]
  - @substrate-platform/contracts@0.2.0-canary.8
  - @substrate-platform/db@0.2.0-canary.8

## 0.2.0-canary.5

### Patch Changes

- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.5
  - @substrate-platform/db@0.2.0-canary.5

## 0.2.0-canary.4

### Patch Changes

- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.4
  - @substrate-platform/db@0.2.0-canary.4

## 0.2.0-canary.3

### Patch Changes

- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.3
  - @substrate-platform/db@0.2.0-canary.3
