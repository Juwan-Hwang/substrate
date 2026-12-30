import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const created: Record<string, unknown[]> = {};
  const push = (name: string, value: unknown) => {
    const list = created[name] ?? [];
    list.push(value);
    created[name] = list;
  };
  const record = (name: string) =>
    class {
      opts: unknown;
      constructor(opts?: unknown) {
        this.opts = opts;
        push(name, opts);
      }
    };
  const sdk = { start: vi.fn(), shutdown: vi.fn(async () => {}) };
  return {
    created,
    push,
    record,
    sdk,
    setLogger: vi.fn(),
    getNodeAutoInstrumentations: vi.fn((cfg: unknown) => ({ auto: cfg })),
    resourceFromAttributes: vi.fn((attrs: Record<string, unknown>) => ({ attrs })),
  };
});

vi.mock('@opentelemetry/sdk-node', () => ({
  NodeSDK: class {
    constructor(opts: unknown) {
      h.push('NodeSDK', opts);
      // biome-ignore lint/correctness/noConstructorReturn: return the shared spy object
      return h.sdk;
    }
  },
}));
vi.mock('@opentelemetry/exporter-trace-otlp-http', () => ({
  OTLPTraceExporter: h.record('trace'),
}));
vi.mock('@opentelemetry/exporter-metrics-otlp-http', () => ({
  OTLPMetricExporter: h.record('metric'),
}));
vi.mock('@opentelemetry/exporter-logs-otlp-http', () => ({ OTLPLogExporter: h.record('log') }));
vi.mock('@opentelemetry/sdk-metrics', () => ({
  PeriodicExportingMetricReader: h.record('reader'),
}));
vi.mock('@opentelemetry/sdk-logs', () => ({ BatchLogRecordProcessor: h.record('logProcessor') }));
vi.mock('@opentelemetry/api', () => ({
  diag: { setLogger: h.setLogger },
  DiagConsoleLogger: class {},
  DiagLogLevel: { INFO: 60 },
}));
vi.mock('@opentelemetry/resources', () => ({ resourceFromAttributes: h.resourceFromAttributes }));
vi.mock('@opentelemetry/semantic-conventions', () => ({
  ATTR_SERVICE_NAME: 'service.name',
  ATTR_SERVICE_VERSION: 'service.version',
}));
vi.mock('@opentelemetry/auto-instrumentations-node', () => ({
  getNodeAutoInstrumentations: h.getNodeAutoInstrumentations,
}));
vi.mock('@opentelemetry/sdk-trace-base', () => ({
  ParentBasedSampler: h.record('parentSampler'),
  TraceIdRatioBasedSampler: class {
    ratio: number;
    constructor(ratio: number) {
      this.ratio = ratio;
      h.push('ratio', ratio);
    }
  },
}));

let sigterm: (() => void) | undefined;

async function loadFresh() {
  vi.resetModules();
  return import('../otel');
}

beforeEach(() => {
  for (const k of Object.keys(h.created)) delete h.created[k];
  h.sdk.start.mockClear();
  h.sdk.shutdown.mockReset().mockResolvedValue(undefined);
  sigterm = undefined;
  vi.spyOn(process, 'on').mockImplementation(((event: string, fn: () => void) => {
    if (event === 'SIGTERM') sigterm = fn;
    return process;
  }) as typeof process.on);
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('startOTEL', () => {
  it('wires OTLP exporters, sampler and resource from config', async () => {
    const { startOTEL } = await loadFresh();
    const headers = { Authorization: 'Basic abc=' };
    await startOTEL({
      endpoint: 'https://otlp.example',
      headers,
      serviceName: 'svc',
      traceSampleRate: 0.25,
    });
    expect(h.created.trace).toEqual([{ url: 'https://otlp.example/v1/traces', headers }]);
    expect(h.created.metric).toEqual([{ url: 'https://otlp.example/v1/metrics', headers }]);
    expect(h.created.log).toEqual([{ url: 'https://otlp.example/v1/logs', headers }]);
    expect(h.created.ratio).toEqual([0.25]);
    expect(h.created.reader?.[0]).toMatchObject({ exportIntervalMillis: 10_000 });
    expect(h.resourceFromAttributes.mock.calls.at(-1)?.[0]).toMatchObject({
      'service.name': 'svc',
    });
    expect(h.getNodeAutoInstrumentations).toHaveBeenCalledWith({
      '@opentelemetry/instrumentation-fs': { enabled: false },
    });
    expect(h.setLogger).toHaveBeenCalled();
    const sdkOpts = h.created.NodeSDK?.[0] as Record<string, unknown[]>;
    expect(sdkOpts.metricReaders).toHaveLength(1);
    expect(sdkOpts.logRecordProcessors).toHaveLength(1);
    expect(h.sdk.start).toHaveBeenCalledTimes(1);
    expect(console.info).toHaveBeenCalledWith(
      '[OTel] SDK started — exporting to https://otlp.example',
    );
  });

  it('defaults headers, service name and full sampling; clamps the ratio', async () => {
    const { startOTEL } = await loadFresh();
    await startOTEL({ endpoint: 'https://e' });
    expect(h.created.trace).toEqual([{ url: 'https://e/v1/traces', headers: {} }]);
    expect(h.created.ratio).toEqual([1]);
    expect(h.resourceFromAttributes.mock.calls.at(-1)?.[0]).toMatchObject({
      'service.name': 'substrate',
    });

    const again = await loadFresh();
    await again.startOTEL({ endpoint: 'https://e', traceSampleRate: 7 });
    const third = await loadFresh();
    await third.startOTEL({ endpoint: 'https://e', traceSampleRate: -1 });
    expect(h.created.ratio).toEqual([1, 1, 0]);
  });

  it('starts only once per process', async () => {
    const { startOTEL } = await loadFresh();
    await startOTEL({ endpoint: 'https://e' });
    await startOTEL({ endpoint: 'https://other' });
    expect(h.sdk.start).toHaveBeenCalledTimes(1);
    expect(h.created.trace).toHaveLength(1);
  });

  it('shuts the SDK down on SIGTERM and logs failures', async () => {
    const { startOTEL } = await loadFresh();
    await startOTEL({ endpoint: 'https://e' });
    expect(sigterm).toBeTypeOf('function');
    sigterm?.();
    await vi.waitFor(() => expect(console.info).toHaveBeenCalledWith('[OTel] SDK shut down'));

    h.sdk.shutdown.mockRejectedValueOnce(new Error('flush timeout'));
    sigterm?.();
    await vi.waitFor(() =>
      expect(console.error).toHaveBeenCalledWith('[OTel] SDK shutdown error', expect.any(Error)),
    );
  });
});
