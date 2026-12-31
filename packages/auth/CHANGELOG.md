# @substrate-platform/auth

## 0.2.0-canary.16

### Patch Changes

- @substrate-platform/contracts@0.2.0-canary.16

## 0.2.0-canary.15

### Minor Changes

- e996b32: **Breaking (pre-1.0):**
  
  - graphics now ships compiled ESM + type declarations from `dist/` instead of raw TypeScript, so it works outside Next.js `transpilePackages`. A new `@substrate-platform/graphics/core` entry exposes the types and layout engine without React/Three.js, and the layout Web Worker imports only that (much smaller worker bundle).
  - graphics: `createGraphLayout()` was an identity function; it is now a real deterministic Fruchterman–Reingold layout (`{ iterations, size }` options) usable for SSR and static fallbacks.
  - auth: `guardApi()` and `assertAdmin()` answer unauthenticated requests with **401** (plus `WWW-Authenticate: Bearer` and `Cache-Control: no-store`) instead of 403. 403 is reserved for authenticated callers without permission.
  - tokens: `text.muted` raised to WCAG AA on dark backgrounds; a contrast test now guards all body-text tokens.
  
  Release management: the platform packages are now a changesets **fixed** group, so they always share one version (previously `tokens`, `config` and `wasm` lagged at `canary.0`).
- 8a27131: Security hardening.
  
  - auth: session cookies are now signed with a key derived from the admin secret (or a new dedicated `sessionSecret` option) instead of the raw password. Existing sessions are invalidated once on upgrade.
  - auth: `extractClientIp` no longer trusts spoofable forwarding headers by default; it auto-detects Cloudflare Workers and Vercel, or honours `trustProxy: true` / `proxyHeader`.
  - auth: `createDevelopmentIdentityProvider` never grants access in production or for proxied requests.
  - auth: in-memory rate limiter memory is bounded (`maxKeys`), session tokens with a future `iat` are rejected, `SameSite=None` cookies always carry `Secure`, logout honours `secureCookie`/`sameSite`, and auth responses are `Cache-Control: no-store`.
  - edge: Turnstile verification fails closed on network errors, timeouts, non-2xx responses and oversized tokens, supports `expectedHostname`/`expectedAction`, works when `process` is undefined, and `turnstileMiddleware` is now exported. The Redis rate limiter no longer undercounts concurrent requests.
  - create-substrate-site: the generated CSP no longer uses `'strict-dynamic'` without nonces, which blocked Next.js bootstrap scripts.
  - site/contracts: `SiteIdentity` gains optional `description` and `locale`; `createMetadata` now emits `description`, `applicationName`, Open Graph `siteName`/`url`/`locale` and a Twitter card, and fails fast on a relative `url`.

### Patch Changes

- Updated dependencies [8a27131]
- Updated dependencies [1f97f54]
  - @substrate-platform/contracts@0.2.0-canary.15

## 0.2.0-canary.11

### Patch Changes

- Updated dependencies
  - @substrate-platform/contracts@0.2.0-canary.11

## 0.2.0-canary.10

### Patch Changes

- b33903d: feat(auth): introduce Passkey / WebAuthn registration and authentication ceremonies, PasskeyCredentialStore contract seam, in-memory store, stateless challenge cookies, and amr-stamped unified session issuance
- Updated dependencies [b33903d]
  - @substrate-platform/contracts@0.2.0-canary.10

## 0.2.0-canary.8

### Patch Changes

- 14e0a26: feat(auth): introduce @substrate-platform/auth package with dual-channel static token and HMAC session primitives, elevated identity contracts, timing-safe crypto, and Open Redirect defense
- Updated dependencies [14e0a26]
  - @substrate-platform/contracts@0.2.0-canary.8
