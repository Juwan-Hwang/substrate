---
"@substrate-platform/graphics": minor
"@substrate-platform/auth": minor
"@substrate-platform/tokens": patch
---

**Breaking (pre-1.0):**

- graphics now ships compiled ESM + type declarations from `dist/` instead of raw TypeScript, so it works outside Next.js `transpilePackages`. A new `@substrate-platform/graphics/core` entry exposes the types and layout engine without React/Three.js, and the layout Web Worker imports only that (much smaller worker bundle).
- graphics: `createGraphLayout()` was an identity function; it is now a real deterministic Fruchterman–Reingold layout (`{ iterations, size }` options) usable for SSR and static fallbacks.
- auth: `guardApi()` and `assertAdmin()` answer unauthenticated requests with **401** (plus `WWW-Authenticate: Bearer` and `Cache-Control: no-store`) instead of 403. 403 is reserved for authenticated callers without permission.
- tokens: `text.muted` raised to WCAG AA on dark backgrounds; a contrast test now guards all body-text tokens.

Release management: the platform packages are now a changesets **fixed** group, so they always share one version (previously `tokens`, `config` and `wasm` lagged at `canary.0`).
