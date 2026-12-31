# @substrate-platform/db

## 0.2.0-canary.16

## 0.2.0-canary.15

### Minor Changes

- 1f97f54: - **zod 4** across the platform (`zod@^4.6.7`, `@asteasolutions/zod-to-openapi@^8`, `drizzle-zod@^0.8`). Consumers using zod 3 schemas with these packages must upgrade.
  - db: schemas keep their inferred types instead of being widened to `z.ZodType`.
  - Removed unused runtime dependencies (content no longer pulls in `@vercel/og`, `velite` or `zod`; ai no longer pulls in `@ai-sdk/react` or `db`; edge no longer pulls in `db`/`zod`; graphics drops `@react-three/postprocessing`; site drops `auth`), shrinking install size for consumers.
  - Type declarations now use explicit `.js` specifiers, so every package resolves correctly under `moduleResolution: node16/nodenext` (verified with `attw`).
  - graphics exports its TSL shaders (`noiseDisplacement`, `edgeGlow`) and `GRAPH_LAYOUT_WGSL`.

### Patch Changes

- a1352c7: Fixes found while raising coverage to 90%+:
  
  - db: the Turso read-replica guard could be bypassed by leading SQL comments or `WITH … DELETE/INSERT/UPDATE` CTEs; `batch()` now forwards the transaction mode.
  - site: OTLP header parsing no longer truncates values containing `=` (e.g. base64 Basic auth).
  - create-substrate-site: the generated `lib/logs.ts` header is now rewritten for the new site instead of keeping the template blurb.

## 0.2.0-canary.11

### Patch Changes

- Updated dependencies
  - @substrate-platform/contracts@0.2.0-canary.11

## 0.2.0-canary.10

### Patch Changes

- Updated dependencies [b33903d]
  - @substrate-platform/contracts@0.2.0-canary.10

## 0.2.0-canary.8

### Patch Changes

- Updated dependencies [14e0a26]
  - @substrate-platform/contracts@0.2.0-canary.8

## 0.2.0-canary.5

### Patch Changes

- a51ca04: Stabilize contracts, enhance two-phase publish protocol with SHA-256 confirmation fingerprint validation, add generic lifecycle engine and AsyncLocalStorage transaction context.
- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.5

## 0.2.0-canary.4

### Patch Changes

- a51ca04: Stabilize contracts, enhance two-phase publish protocol with SHA-256 confirmation fingerprint validation, add generic lifecycle engine and AsyncLocalStorage transaction context.
- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.4

## 0.2.0-canary.3

### Patch Changes

- a51ca04: Stabilize contracts, enhance two-phase publish protocol with SHA-256 confirmation fingerprint validation, add generic lifecycle engine and AsyncLocalStorage transaction context.
- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.3
