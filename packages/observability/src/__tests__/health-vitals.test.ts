import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHealthHandler, createLogger, createVitalsHandler, runHealthChecks } from '../index';

afterEach(() => vi.restoreAllMocks());

describe('createLogger (json)', () => {
  it('emits one JSON line with level, scope, base fields and serialized errors', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const log = createLogger('api', { format: 'json', base: { service: 'web' } });
    log.error('boom', { err: new Error('bad'), userId: 7 });
    const line = JSON.parse(spy.mock.calls[0]![0] as string);
    expect(line).toMatchObject({
      level: 'error',
      scope: 'api',
      msg: 'boom',
      service: 'web',
      userId: 7,
    });
    expect(line.err).toMatchObject({ name: 'Error', message: 'bad' });
    expect(typeof line.time).toBe('string');
  });

  it('filters below the minimum level and supports child fields', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const log = createLogger('api', { format: 'json', level: 'info' });
    log.debug('hidden');
    log.child({ requestId: 'r1' }).info('shown');
    expect(info).toHaveBeenCalledTimes(1);
    expect(JSON.parse(info.mock.calls[0]![0] as string)).toMatchObject({
      msg: 'shown',
      requestId: 'r1',
    });
  });
});

describe('health', () => {
  it('passes when all checks pass and reports latency', async () => {
    const res = await runHealthChecks({ version: '1.0.0', checks: { db: () => true } });
    expect(res.status).toBe('pass');
    expect(res.version).toBe('1.0.0');
    expect(res.checks?.db?.[0]).toMatchObject({ status: 'pass', observedUnit: 'ms' });
  });

  it('returns 503 when a critical check fails, without leaking the error', async () => {
    const handler = createHealthHandler({
      checks: {
        db: () => {
          throw new Error('postgres://user:secret@host');
        },
      },
    });
    const res = await handler(new Request('https://x.dev/api/health'));
    expect(res.status).toBe(503);
    expect(res.headers.get('content-type')).toBe('application/health+json');
    const body = await res.text();
    expect(body).not.toContain('secret');
    expect(JSON.parse(body).status).toBe('fail');
  });

  it('degrades to warn for non-critical failures and times out slow checks', async () => {
    const res = await runHealthChecks({
      timeoutMs: 20,
      checks: { cache: { run: () => new Promise((r) => setTimeout(r, 200)), critical: false } },
    });
    expect(res.status).toBe('warn');
    expect(res.checks?.cache?.[0]?.output).toMatch(/timed out/);
  });

  it('skips dependency checks for liveness probes', async () => {
    const check = vi.fn();
    const res = await createHealthHandler({ checks: { db: check } })(
      new Request('https://x.dev/h?probe=live'),
    );
    expect(res.status).toBe(200);
    expect(check).not.toHaveBeenCalled();
  });
});

describe('vitals handler', () => {
  it('accepts valid beacons and rejects garbage', async () => {
    const handler = createVitalsHandler();
    const ok = await handler(
      new Request('https://x.dev/api/vitals', {
        method: 'POST',
        body: JSON.stringify([
          { name: 'LCP', value: 1200, id: 'a', rating: 'good', route: '/posts/123' },
          { name: 'EVIL', value: 1, id: 'b', route: '/' },
          { name: 'CLS', value: -1, id: 'c', route: '/' },
        ]),
      }),
    );
    expect(ok.status).toBe(204);
    expect(
      (await handler(new Request('https://x.dev/v', { method: 'POST', body: '{' }))).status,
    ).toBe(400);
    expect((await handler(new Request('https://x.dev/v'))).status).toBe(405);
  });
});
