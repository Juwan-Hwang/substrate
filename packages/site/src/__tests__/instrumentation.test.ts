import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const preset = (name: string) => ({ name }) as unknown;
  return {
    features: {
      initFeatures: vi.fn(),
      validateEnv: vi.fn((): string[] => []),
      minimalSiteFeatures: preset('minimal'),
      graphicsLabFeatures: preset('graphics'),
      aiArchiveFeatures: preset('ai-archive'),
      realtimeRoomFeatures: preset('realtime'),
      referenceFeatures: preset('reference'),
    },
    startOTEL: vi.fn(async (_config: Record<string, unknown>) => {}),
  };
});

vi.mock('@substrate-platform/config/features', () => h.features);
vi.mock('@substrate-platform/observability/otel', () => ({ startOTEL: h.startOTEL }));

import { registerInstrumentation } from '../instrumentation';

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  h.features.initFeatures.mockClear();
  h.features.validateEnv.mockReset().mockReturnValue([]);
  h.startOTEL.mockClear();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubEnv('NEXT_RUNTIME', '');
  vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', '');
  vi.stubEnv('OTEL_EXPORTER_OTLP_HEADERS', '');
  vi.stubEnv('OTEL_SERVICE_NAME', '');
  vi.stubEnv('OTEL_TRACES_SAMPLE_RATE', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('registerInstrumentation', () => {
  it('initialises the named preset and skips OTel outside the Node runtime', async () => {
    await registerInstrumentation({ featurePreset: 'graphics' })();
    expect(h.features.initFeatures).toHaveBeenCalledWith(h.features.graphicsLabFeatures);
    expect(h.startOTEL).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('defaults to minimal in production and reference otherwise', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await registerInstrumentation()();
    expect(h.features.initFeatures).toHaveBeenLastCalledWith(h.features.minimalSiteFeatures);
    vi.stubEnv('NODE_ENV', 'development');
    await registerInstrumentation({})();
    expect(h.features.initFeatures).toHaveBeenLastCalledWith(h.features.referenceFeatures);
  });

  it('prefers an explicit manifest and warns about missing env vars', async () => {
    const custom = { custom: true } as never;
    h.features.validateEnv.mockReturnValue(['A_KEY', 'B_KEY']);
    await registerInstrumentation({ featurePreset: 'realtime', featureManifest: custom })();
    expect(h.features.initFeatures).toHaveBeenCalledWith(custom);
    expect(h.features.validateEnv).toHaveBeenCalledWith(custom);
    expect(warn).toHaveBeenCalledWith('[features] Missing env vars: A_KEY, B_KEY');
  });

  it('warns and skips the SDK when no OTLP endpoint is configured on Node', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    await registerInstrumentation({ featurePreset: 'minimal' })();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('OTEL_EXPORTER_OTLP_ENDPOINT not set'),
    );
    expect(h.startOTEL).not.toHaveBeenCalled();
  });

  it('starts OTel with parsed headers and env defaults', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'https://otlp.example');
    vi.stubEnv('OTEL_EXPORTER_OTLP_HEADERS', ' x-team = core ,broken, =nokey,x-env=prod');
    vi.stubEnv('OTEL_SERVICE_NAME', 'env-service');
    vi.stubEnv('OTEL_TRACES_SAMPLE_RATE', '0.5');
    await registerInstrumentation({ featurePreset: 'ai-archive' })();
    expect(h.startOTEL).toHaveBeenCalledWith({
      endpoint: 'https://otlp.example',
      headers: { 'x-team': 'core', 'x-env': 'prod' },
      serviceName: 'env-service',
      traceSampleRate: 0.5,
    });
  });

  it('keeps "=" inside header values (e.g. base64 Basic auth padding)', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'https://otlp.example');
    vi.stubEnv('OTEL_EXPORTER_OTLP_HEADERS', 'Authorization=Basic dXNlcjpwYXNzMQ==');
    await registerInstrumentation({ featurePreset: 'minimal' })();
    expect(h.startOTEL.mock.calls[0]?.[0]).toMatchObject({
      headers: { Authorization: 'Basic dXNlcjpwYXNzMQ==' },
    });
  });

  it('lets config override service name and sample rate', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'https://otlp.example');
    await registerInstrumentation({ serviceName: 'mine', traceSampleRate: 1 })();
    expect(h.startOTEL).toHaveBeenCalledWith({
      endpoint: 'https://otlp.example',
      headers: {},
      serviceName: 'mine',
      traceSampleRate: 1,
    });
  });
});
