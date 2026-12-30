import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  postgres: vi.fn((url: string, opts: unknown) => ({ url, opts })),
  drizzle: vi.fn((client: unknown) => ({ drizzleOf: client })),
}));

vi.mock('../durable-objects', () => ({ ExperimentDO: class {} }));
vi.mock('postgres', () => ({ default: h.postgres }));
vi.mock('drizzle-orm/postgres-js', () => ({ drizzle: h.drizzle }));

import { createDb, createEdgeApp, type Env, getAllowedOrigins } from '../index';
import { turnstileMiddleware } from '../turnstile';

const env = (origins?: string) => ({ ALLOWED_ORIGINS: origins }) as unknown as Env;

describe('getAllowedOrigins', () => {
  it('splits, trims and drops empty entries', () => {
    expect(getAllowedOrigins(env(' https://a.com , ,https://b.com,'))).toEqual([
      'https://a.com',
      'https://b.com',
    ]);
    expect(getAllowedOrigins(env(undefined))).toEqual([]);
  });
});

describe('createDb', () => {
  it('builds an encoded Hyperdrive connection string with a single connection', async () => {
    const { db, client } = await createDb({
      user: 'us er',
      password: 'p@ss/word',
      host: 'db.internal',
      port: 5432,
      database: 'my db',
    } as unknown as Hyperdrive);
    expect(h.postgres).toHaveBeenCalledWith(
      'postgresql://us%20er:p%40ss%2Fword@db.internal:5432/my%20db',
      { max: 1 },
    );
    expect(db).toEqual({ drizzleOf: client });
  });
});

describe('createEdgeApp', () => {
  const app = createEdgeApp();

  it('serves /health', async () => {
    const res = await app.request('/health', {}, env('https://a.com'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('reflects allowed origins with credentials and rejects others', async () => {
    const ok = await app.request(
      '/health',
      { headers: { Origin: 'https://a.com' } },
      env('https://a.com'),
    );
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://a.com');
    expect(ok.headers.get('access-control-allow-credentials')).toBe('true');
    const bad = await app.request(
      '/health',
      { headers: { Origin: 'https://evil.com' } },
      env('https://a.com'),
    );
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('falls back to localhost:3000 when no origins are configured', async () => {
    const res = await app.request(
      '/health',
      { headers: { Origin: 'http://localhost:3000' } },
      env(''),
    );
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');
  });

  it('answers preflight requests with the allowed methods and headers', async () => {
    const res = await app.request(
      '/anything',
      {
        method: 'OPTIONS',
        headers: { Origin: 'https://a.com', 'Access-Control-Request-Method': 'POST' },
      },
      env('https://a.com'),
    );
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-methods')).toBe('GET,POST,OPTIONS');
    expect(res.headers.get('access-control-allow-headers')).toContain('cf-turnstile-response');
    expect(res.headers.get('access-control-max-age')).toBe('86400');
  });
});

describe('turnstileMiddleware', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const ctx = (headers: Record<string, string>) => ({
    req: { header: (name: string) => headers[name] },
  });

  it('rejects requests without a token', async () => {
    const next = vi.fn(async () => {});
    const res = await turnstileMiddleware({ secretKey: 's' })(ctx({}), next);
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({ error: 'Missing Turnstile token' });
    expect(next).not.toHaveBeenCalled();
  });

  it('forwards the connecting IP and calls next on success', async () => {
    vi.mocked(fetch).mockResolvedValue(Response.json({ success: true }));
    const next = vi.fn(async () => {});
    const res = await turnstileMiddleware({ secretKey: 's' })(
      ctx({ 'cf-turnstile-response': 'tok', 'cf-connecting-ip': '1.2.3.4' }),
      next,
    );
    expect(res).toBeUndefined();
    expect(next).toHaveBeenCalled();
    const body = vi.mocked(fetch).mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(body.get('remoteip')).toBe('1.2.3.4');
  });

  it('returns 403 with error codes when verification fails', async () => {
    vi.mocked(fetch).mockResolvedValue(
      Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] }),
    );
    const next = vi.fn(async () => {});
    const res = await turnstileMiddleware({ secretKey: 's' })(
      ctx({ 'cf-turnstile-response': 'tok' }),
      next,
    );
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({
      error: 'Bot verification failed',
      codes: ['timeout-or-duplicate'],
    });
    expect(next).not.toHaveBeenCalled();
  });
});
