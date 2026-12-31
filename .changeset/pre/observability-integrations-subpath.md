---
"@substrate-platform/observability": minor
"@substrate-platform/site": patch
---

**Breaking:** `initSentry` and `createPostHog` moved from the main entry to `@substrate-platform/observability/integrations`. Turbopack resolves every `import()` it sees, so importing the barrel (which `@substrate-platform/site` does for OTel) failed the build of any app without the optional `@sentry/nextjs` / `posthog-node` peers. `@substrate-platform/site` now imports `startOTEL` from the `/otel` subpath.
