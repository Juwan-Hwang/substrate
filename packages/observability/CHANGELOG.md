# @substrate-platform/observability

## 0.2.0-canary.16

### Minor Changes

- 247e925: **Breaking:** `initSentry` and `createPostHog` moved from the main entry to `@substrate-platform/observability/integrations`. Turbopack resolves every `import()` it sees, so importing the barrel (which `@substrate-platform/site` does for OTel) failed the build of any app without the optional `@sentry/nextjs` / `posthog-node` peers. `@substrate-platform/site` now imports `startOTEL` from the `/otel` subpath.

## 0.2.0-canary.15

### Minor Changes

- 1185f53: Observability overhaul (breaking):
  
  - `createLogger(scope, { level, format, base })` now emits structured JSON in production with `trace_id`/`span_id` correlation, honours `LOG_LEVEL`, adds `info/warn/error/debug/trace` and `child()`; `metric()` records real OTel histograms.
  - New `createHealthHandler()` / `runHealthChecks()` (`application/health+json`, readiness + `?probe=live`, per-check timeouts, no error leakage).
  - New Web Vitals pipeline: `reportWebVital` / `createVitalsReporter` (sendBeacon batching) and `createVitalsHandler` (OTel histograms with bounded route cardinality).
  - `startOTEL` now honours `traceSampleRate` (parent-based ratio sampler); OpenTelemetry upgraded to SDK 0.303 / resources 3.
  - `@sentry/nextjs` (≥10) and `posthog-node` (≥5) are now optional peer dependencies instead of hard dependencies.
  - Subpath exports: `/logger`, `/health`, `/vitals`, `/otel`.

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

- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.5

## 0.2.0-canary.4

### Patch Changes

- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.4

## 0.2.0-canary.3

### Patch Changes

- Updated dependencies [a51ca04]
  - @substrate-platform/contracts@0.2.0-canary.3
