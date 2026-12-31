# @substrate-platform/tokens

## 0.2.0-canary.16

## 0.2.0-canary.15

### Patch Changes

- e996b32: **Breaking (pre-1.0):**
  
  - graphics now ships compiled ESM + type declarations from `dist/` instead of raw TypeScript, so it works outside Next.js `transpilePackages`. A new `@substrate-platform/graphics/core` entry exposes the types and layout engine without React/Three.js, and the layout Web Worker imports only that (much smaller worker bundle).
  - graphics: `createGraphLayout()` was an identity function; it is now a real deterministic Fruchterman–Reingold layout (`{ iterations, size }` options) usable for SSR and static fallbacks.
  - auth: `guardApi()` and `assertAdmin()` answer unauthenticated requests with **401** (plus `WWW-Authenticate: Bearer` and `Cache-Control: no-store`) instead of 403. 403 is reserved for authenticated callers without permission.
  - tokens: `text.muted` raised to WCAG AA on dark backgrounds; a contrast test now guards all body-text tokens.
  
  Release management: the platform packages are now a changesets **fixed** group, so they always share one version (previously `tokens`, `config` and `wasm` lagged at `canary.0`).
- 56341de: Quality pass.
  
  - ui: `Button` accepts every native button attribute (including `type="submit"`, `aria-*`, `data-*`) and disables itself while `busy`; `Box`/`Stack`/`GlassCard` forward div attributes; `Switch` exposes `role="switch"`, `aria-checked`, `aria-label`, `disabled`, `name` and `id`; no stray whitespace in class names; `buttonVariants` and `BoxProps` are exported.
  - graphics: `createLayoutWorker().init()` now rejects instead of hanging forever when the worker reports an error, fails to load, is re-initialised or is terminated. Tests are no longer published.
  - content: `stripXmlControlChars` also removes unpaired surrogates and U+FFFE/U+FFFF, so generated feeds are always well-formed XML.
  - site: the "Powered by Substrate" footer meets WCAG AA contrast and underlines its link, using inline styles so it renders correctly even though consumer Tailwind does not scan the package.
  - ui: `registerPaintWorklets()` no longer throws a `ReferenceError` when `CSS` is undefined (SSR, workers).
  - tokens: tertiary text raised to WCAG AA contrast (dark 0.5 alpha, light 0.6 alpha).
