import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = () => void;

let listeners: Map<string, Listener[]>;
let doc: { visibilityState: string };

async function loadFresh() {
  vi.resetModules();
  return import('../vitals');
}

function fireVisibility(state: string) {
  doc.visibilityState = state;
  for (const fn of listeners.get('visibilitychange') ?? []) fn();
}

function beaconBlob(call: unknown[] | undefined): Blob {
  const blob = call?.[1];
  if (!(blob instanceof Blob)) throw new Error('sendBeacon was not called with a Blob');
  return blob;
}

async function beaconBody(call: unknown[] | undefined): Promise<unknown> {
  return JSON.parse(await beaconBlob(call).text());
}

beforeEach(() => {
  vi.useFakeTimers();
  listeners = new Map();
  doc = { visibilityState: 'visible' };
  vi.stubGlobal('addEventListener', (type: string, fn: Listener) => {
    listeners.set(type, [...(listeners.get(type) ?? []), fn]);
  });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('location', { pathname: '/posts/42' });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 204 })),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('createVitalsReporter', () => {
  it('batches metrics and sends them with sendBeacon after 5s', async () => {
    const sendBeacon = vi.fn((_url: string, _data: Blob) => true);
    vi.stubGlobal('navigator', { sendBeacon });
    const { createVitalsReporter } = await loadFresh();
    const report = createVitalsReporter('/rum');

    report({ name: 'LCP', value: 1200, id: 'a', rating: 'good', navigationType: 'navigate' });
    report({ name: 'CLS', value: 0.01, id: 'b' });
    // Unknown metric names are dropped.
    report({ name: 'XYZ' as never, value: 1, id: 'c' });
    expect(sendBeacon).not.toHaveBeenCalled();

    vi.advanceTimersByTime(5000);
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(sendBeacon.mock.calls[0]?.[0]).toBe('/rum');
    expect(beaconBlob(sendBeacon.mock.calls[0]).type).toBe('application/json');
    expect(await beaconBody(sendBeacon.mock.calls[0])).toEqual([
      {
        name: 'LCP',
        value: 1200,
        id: 'a',
        rating: 'good',
        navigationType: 'navigate',
        route: '/posts/42',
      },
      { name: 'CLS', value: 0.01, id: 'b', route: '/posts/42' },
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('schedules a single flush per batch and starts a new one afterwards', async () => {
    const sendBeacon = vi.fn((_url: string, _data: Blob) => true);
    vi.stubGlobal('navigator', { sendBeacon });
    const { createVitalsReporter } = await loadFresh();
    const report = createVitalsReporter();
    report({ name: 'FCP', value: 1, id: '1' });
    report({ name: 'TTFB', value: 2, id: '2' });
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(5000);
    report({ name: 'INP', value: 3, id: '3' });
    vi.advanceTimersByTime(5000);
    expect(sendBeacon).toHaveBeenCalledTimes(2);
    expect(sendBeacon.mock.calls[1]?.[0]).toBe('/api/vitals');
    expect(await beaconBody(sendBeacon.mock.calls[1])).toHaveLength(1);
  });

  it('flushes immediately when the page becomes hidden, and only then', async () => {
    const sendBeacon = vi.fn((_url: string, _data: Blob) => true);
    vi.stubGlobal('navigator', { sendBeacon });
    const { createVitalsReporter } = await loadFresh();
    const report = createVitalsReporter('/rum');
    fireVisibility('hidden');
    expect(sendBeacon).not.toHaveBeenCalled(); // empty queue → nothing to send
    report({ name: 'FID', value: 8, id: 'x' });
    fireVisibility('visible');
    expect(sendBeacon).not.toHaveBeenCalled();
    fireVisibility('hidden');
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    // The pending timer then finds an empty queue.
    vi.advanceTimersByTime(5000);
    expect(sendBeacon).toHaveBeenCalledTimes(1);
  });

  it('falls back to a keepalive fetch when sendBeacon is missing or refuses', async () => {
    vi.stubGlobal('navigator', { sendBeacon: vi.fn(() => false) });
    const { createVitalsReporter } = await loadFresh();
    const report = createVitalsReporter('/rum');
    report({ name: 'LCP', value: 10, id: 'a' });
    vi.advanceTimersByTime(5000);
    expect(fetch).toHaveBeenCalledWith('/rum', {
      method: 'POST',
      body: JSON.stringify([{ name: 'LCP', value: 10, id: 'a', route: '/posts/42' }]),
      keepalive: true,
      headers: { 'content-type': 'application/json' },
    });

    vi.stubGlobal('navigator', {});
    report({ name: 'LCP', value: 11, id: 'b' });
    vi.advanceTimersByTime(5000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('uses "/" as the route when location is unavailable', async () => {
    vi.stubGlobal('navigator', undefined);
    vi.stubGlobal('location', undefined);
    const { createVitalsReporter } = await loadFresh();
    createVitalsReporter('/rum')({ name: 'CLS', value: 0, id: 'z' });
    vi.advanceTimersByTime(5000);
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0]?.[1]?.body as string);
    expect(body[0].route).toBe('/');
  });

  it('works without addEventListener or fetch (e.g. SSR)', async () => {
    vi.stubGlobal('addEventListener', undefined);
    vi.stubGlobal('navigator', undefined);
    vi.stubGlobal('fetch', undefined);
    const { reportWebVital } = await loadFresh();
    reportWebVital({ name: 'LCP', value: 1, id: 'a' });
    expect(() => vi.advanceTimersByTime(5000)).not.toThrow();
  });
});

describe('createVitalsHandler', () => {
  it('rejects non-POST and malformed bodies', async () => {
    const { createVitalsHandler } = await loadFresh();
    const handler = createVitalsHandler();
    const get = await handler(new Request('https://x/api/vitals'));
    expect(get.status).toBe(405);
    expect(get.headers.get('allow')).toBe('POST');
    const bad = await handler(new Request('https://x/api/vitals', { method: 'POST', body: '{' }));
    expect(bad.status).toBe(400);
  });

  it('accepts a single beacon object and applies a custom route normaliser and batch cap', async () => {
    const { createVitalsHandler } = await loadFresh();
    const normalizeRoute = vi.fn((r: string) => r.toUpperCase());
    const handler = createVitalsHandler({ normalizeRoute, maxBatch: 1 });
    const one = { name: 'LCP', value: 5, id: 'a', route: '/a' };
    const res = await handler(
      new Request('https://x', { method: 'POST', body: JSON.stringify(one) }),
    );
    expect(res.status).toBe(204);
    expect(normalizeRoute).toHaveBeenCalledWith('/a');
    await handler(
      new Request('https://x', {
        method: 'POST',
        body: JSON.stringify([one, { ...one, route: '/b' }]),
      }),
    );
    expect(normalizeRoute).toHaveBeenCalledTimes(2);
    expect(normalizeRoute).not.toHaveBeenCalledWith('/b');
  });
});
