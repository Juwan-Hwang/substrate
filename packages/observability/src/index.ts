/**
 * @substrate-platform/observability — telemetry for Substrate sites.
 *
 * - `startOTEL()`            OpenTelemetry Node SDK → any OTLP backend (Grafana, Honeycomb…)
 * - `createLogger()`         structured JSON logs with trace correlation + OTel metrics
 * - `createHealthHandler()`  `application/health+json` liveness/readiness endpoint
 * - `createVitalsHandler()`  Core Web Vitals beacons → OTel histograms (see `reportWebVital`)
 * - `initSentry()` / `createPostHog()`  optional vendor integrations (optional peers)
 */
export {
  createHealthHandler,
  type HealthCheck,
  type HealthCheckResult,
  type HealthOptions,
  type HealthResponse,
  type HealthStatus,
  runHealthChecks,
} from './health';
export { createPostHog, initSentry, type PostHogConfig, type SentryConfig } from './integrations';
export {
  createLogger,
  type LogEntry,
  type Logger,
  type LoggerOptions,
  type LogLevel,
  type Metric,
} from './logger';
export { type OTelConfig, startOTEL } from './otel';
export {
  createVitalsHandler,
  createVitalsReporter,
  reportWebVital,
  type VitalsHandlerOptions,
  type WebVital,
  type WebVitalName,
} from './vitals';
