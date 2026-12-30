---
"@substrate-platform/observability": minor
---

Observability overhaul (breaking):

- `createLogger(scope, { level, format, base })` now emits structured JSON in production with `trace_id`/`span_id` correlation, honours `LOG_LEVEL`, adds `info/warn/error/debug/trace` and `child()`; `metric()` records real OTel histograms.
- New `createHealthHandler()` / `runHealthChecks()` (`application/health+json`, readiness + `?probe=live`, per-check timeouts, no error leakage).
- New Web Vitals pipeline: `reportWebVital` / `createVitalsReporter` (sendBeacon batching) and `createVitalsHandler` (OTel histograms with bounded route cardinality).
- `startOTEL` now honours `traceSampleRate` (parent-based ratio sampler); OpenTelemetry upgraded to SDK 0.303 / resources 3.
- `@sentry/nextjs` (≥10) and `posthog-node` (≥5) are now optional peer dependencies instead of hard dependencies.
- Subpath exports: `/logger`, `/health`, `/vitals`, `/otel`.
