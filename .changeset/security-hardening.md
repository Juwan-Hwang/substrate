---
"@substrate-platform/auth": minor
"@substrate-platform/edge": minor
"create-substrate-site": patch
"@substrate-platform/site": minor
"@substrate-platform/contracts": minor
---

Security hardening.

- auth: session cookies are now signed with a key derived from the admin secret (or a new dedicated `sessionSecret` option) instead of the raw password. Existing sessions are invalidated once on upgrade.
- auth: `extractClientIp` no longer trusts spoofable forwarding headers by default; it auto-detects Cloudflare Workers and Vercel, or honours `trustProxy: true` / `proxyHeader`.
- auth: `createDevelopmentIdentityProvider` never grants access in production or for proxied requests.
- auth: in-memory rate limiter memory is bounded (`maxKeys`), session tokens with a future `iat` are rejected, `SameSite=None` cookies always carry `Secure`, logout honours `secureCookie`/`sameSite`, and auth responses are `Cache-Control: no-store`.
- edge: Turnstile verification fails closed on network errors, timeouts, non-2xx responses and oversized tokens, supports `expectedHostname`/`expectedAction`, works when `process` is undefined, and `turnstileMiddleware` is now exported. The Redis rate limiter no longer undercounts concurrent requests.
- create-substrate-site: the generated CSP no longer uses `'strict-dynamic'` without nonces, which blocked Next.js bootstrap scripts.
- site/contracts: `SiteIdentity` gains optional `description` and `locale`; `createMetadata` now emits `description`, `applicationName`, Open Graph `siteName`/`url`/`locale` and a Twitter card, and fails fast on a relative `url`.
