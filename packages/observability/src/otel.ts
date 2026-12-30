/**
 * OpenTelemetry Node SDK bootstrap (server only). Call from `instrumentation.ts`.
 */
export type OTelConfig = {
  /** Grafana Cloud OTLP endpoint (e.g. https://tempo-prod-XX.grafana.net/otlp). */
  endpoint: string;
  /** Grafana Cloud instance ID + API key, base64-encoded as "instanceId:apiKey". */
  headers?: Record<string, string>;
  /** Sample rate for traces (0.0 to 1.0). */
  traceSampleRate?: number;
  /** Service name for resource attribution. */
  serviceName?: string;
};

let otelStarted = false;

/**
 * Initialise the OpenTelemetry SDK and export traces/metrics/logs
 * to Grafana Cloud via OTLP.
 *
 * Call once at application startup (server-side only).
 * In Next.js, call from instrumentation.ts.
 */
export async function startOTEL(config: OTelConfig) {
  if (otelStarted) return;
  otelStarted = true;

  const { NodeSDK } = await import('@opentelemetry/sdk-node');
  const { OTLPTraceExporter } = await import('@opentelemetry/exporter-trace-otlp-http');
  const { OTLPMetricExporter } = await import('@opentelemetry/exporter-metrics-otlp-http');
  const { OTLPLogExporter } = await import('@opentelemetry/exporter-logs-otlp-http');
  const { PeriodicExportingMetricReader } = await import('@opentelemetry/sdk-metrics');
  const { BatchLogRecordProcessor } = await import('@opentelemetry/sdk-logs');
  const { diag, DiagConsoleLogger, DiagLogLevel } = await import('@opentelemetry/api');
  const { resourceFromAttributes } = await import('@opentelemetry/resources');
  const { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } = await import(
    '@opentelemetry/semantic-conventions'
  );
  const autoInstrumentations = await import('@opentelemetry/auto-instrumentations-node');
  const { ParentBasedSampler, TraceIdRatioBasedSampler } = await import(
    '@opentelemetry/sdk-trace-base'
  );

  const headers = config.headers ?? {};
  const serviceName = config.serviceName ?? 'substrate';

  const traceExporter = new OTLPTraceExporter({
    url: `${config.endpoint}/v1/traces`,
    headers,
  });

  const metricExporter = new OTLPMetricExporter({
    url: `${config.endpoint}/v1/metrics`,
    headers,
  });

  const logExporter = new OTLPLogExporter({
    url: `${config.endpoint}/v1/logs`,
    headers,
  });

  diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.INFO);

  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: serviceName,
      [ATTR_SERVICE_VERSION]: process.env.npm_package_version ?? '0.1.0',
    }),
    traceExporter,
    sampler: new ParentBasedSampler({
      root: new TraceIdRatioBasedSampler(Math.min(1, Math.max(0, config.traceSampleRate ?? 1))),
    }),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: metricExporter,
        exportIntervalMillis: 10_000,
      }),
    ],
    logRecordProcessors: [new BatchLogRecordProcessor({ exporter: logExporter })],
    instrumentations: [
      autoInstrumentations.getNodeAutoInstrumentations({
        '@opentelemetry/instrumentation-fs': { enabled: false },
      }),
    ],
  });

  sdk.start();
  console.info(`[OTel] SDK started — exporting to ${config.endpoint}`);

  // Graceful shutdown.
  process.on('SIGTERM', () => {
    sdk
      .shutdown()
      .then(() => console.info('[OTel] SDK shut down'))
      .catch((err) => console.error('[OTel] SDK shutdown error', err));
  });
}
