# Security Policy

## Supported versions

Substrate is pre-1.0. Security fixes land on `main` and ship in the next
`@canary` release of every `@substrate-platform/*` package. Pin to a canary
version only while you track updates.

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report privately through GitHub's
[private vulnerability reporting](https://github.com/Juwan-Hwang/substrate/security/advisories/new).
Include the affected package and version, a description of the impact, and
steps or a proof of concept to reproduce it.

You can expect an acknowledgement within 3 business days and a fix or
mitigation plan within 14 days for confirmed issues. We will credit you in the
advisory unless you ask us not to.

## Hardening notes for deployers

- `@substrate-platform/auth`: set a dedicated high-entropy `sessionSecret`
  (for example `openssl rand -base64 32`) on both the login handler and the
  identity provider. Only enable `trustProxy` when every request reaches the
  app through a proxy that overwrites forwarding headers.
- `createDevelopmentIdentityProvider()` never grants access when
  `NODE_ENV=production`; do not ship it as your only provider.
- The built-in in-memory rate limiter is per-instance. Use a shared
  `RateLimiter` (Redis, Durable Objects) for multi-instance deployments.
- Write endpoints in the examples (for example `/api/ingest`) require a bearer
  token when a database is configured; set `INGEST_TOKEN`.
