/**
 * Core Web Vitals → OpenTelemetry.
 *
 * Client: pass {@link reportWebVital} to Next.js `useReportWebVitals` (or the
 * `web-vitals` library's `onLCP`/`onINP`/`onCLS`…). It batches with
 * `navigator.sendBeacon` so it never blocks the page or loses data on unload.
 *
 * Server: {@link createVitalsHandler} validates the beacons and records each
 * metric as an OTel histogram (`web_vitals.lcp`, `web_vitals.inp`, …) tagged
 * with route and rating — so RUM lands in the same backend as your traces.
 */
import { metrics } from '@opentelemetry/api';

export type WebVitalName = 'CLS' | 'FCP' | 'INP' | 'LCP' | 'TTFB' | 'FID';

export type WebVital = {
  name: WebVitalName;
  value: number;
  id: string;
  rating?: 'good' | 'needs-improvement' | 'poor';
  navigationType?: string;
};

type Beacon = WebVital & { route: string };

const NAMES = new Set<WebVitalName>(['CLS', 'FCP', 'INP', 'LCP', 'TTFB', 'FID']);
const queue: Beacon[] = [];
let flushScheduled = false;

function flush(endpoint: string) {
  flushScheduled = false;
  if (!queue.length) return;
  const body = JSON.stringify(queue.splice(0));
  const sent =
    typeof navigator !== 'undefined' &&
    typeof navigator.sendBeacon === 'function' &&
    navigator.sendBeacon(endpoint, new Blob([body], { type: 'application/json' }));
  if (!sent && typeof fetch === 'function') {
    void fetch(endpoint, {
      method: 'POST',
      body,
      keepalive: true,
      headers: { 'content-type': 'application/json' },
    });
  }
}

/** Create a reporter bound to an endpoint (default `/api/vitals`). */
export function createVitalsReporter(endpoint = '/api/vitals') {
  if (typeof addEventListener === 'function') {
    addEventListener('visibilitychange', () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') flush(endpoint);
    });
  }
  return (metric: WebVital) => {
    if (!NAMES.has(metric.name)) return;
    queue.push({
      name: metric.name,
      value: metric.value,
      id: metric.id,
      ...(metric.rating ? { rating: metric.rating } : {}),
      ...(metric.navigationType ? { navigationType: metric.navigationType } : {}),
      route: typeof location !== 'undefined' ? location.pathname : '/',
    });
    if (!flushScheduled) {
      flushScheduled = true;
      setTimeout(() => flush(endpoint), 5000);
    }
  };
}

/** Default reporter posting to `/api/vitals`. */
export const reportWebVital = createVitalsReporter();

const UNITS: Record<WebVitalName, string> = {
  CLS: '1',
  FCP: 'ms',
  INP: 'ms',
  LCP: 'ms',
  TTFB: 'ms',
  FID: 'ms',
};

function isBeacon(value: unknown): value is Beacon {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.name === 'string' &&
    NAMES.has(v.name as WebVitalName) &&
    typeof v.value === 'number' &&
    Number.isFinite(v.value) &&
    v.value >= 0 &&
    typeof v.route === 'string' &&
    v.route.length <= 512
  );
}

export type VitalsHandlerOptions = {
  /** Max beacons per request. Default 50. */
  maxBatch?: number;
  /** Collapse dynamic segments to keep metric cardinality bounded. Default: digits/uuids → `:id`. */
  normalizeRoute?: (route: string) => string;
};

const defaultNormalize = (route: string) =>
  route
    .split('?')[0]!
    .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '/:id')
    .replace(/\/\d+(?=\/|$)/g, '/:id');

/** Route handler (POST) that records Web Vitals beacons into OTel histograms. */
export function createVitalsHandler(options: VitalsHandlerOptions = {}) {
  const meter = metrics.getMeter('substrate.web-vitals');
  const histograms = new Map<WebVitalName, ReturnType<typeof meter.createHistogram>>();
  const normalize = options.normalizeRoute ?? defaultNormalize;
  const maxBatch = options.maxBatch ?? 50;

  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST')
      return new Response(null, { status: 405, headers: { allow: 'POST' } });
    let payload: unknown;
    try {
      payload = JSON.parse(await request.text());
    } catch {
      return new Response(null, { status: 400 });
    }
    const beacons = (Array.isArray(payload) ? payload : [payload])
      .slice(0, maxBatch)
      .filter(isBeacon);
    for (const b of beacons) {
      let h = histograms.get(b.name);
      if (!h) {
        h = meter.createHistogram(`web_vitals.${b.name.toLowerCase()}`, { unit: UNITS[b.name] });
        histograms.set(b.name, h);
      }
      h.record(b.value, {
        'http.route': normalize(b.route),
        ...(b.rating ? { 'web_vitals.rating': b.rating } : {}),
        ...(b.navigationType ? { 'web_vitals.navigation_type': b.navigationType } : {}),
      });
    }
    return new Response(null, { status: 204 });
  };
}
