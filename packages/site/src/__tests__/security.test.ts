import { describe, expect, it } from 'vitest';
import { buildCsp, createSecurityHeaders, nextHeaders } from '../security';

const header = (h: Array<{ key: string; value: string }>, key: string) =>
  h.find((x) => x.key === key)?.value;

describe('buildCsp', () => {
  it('never emits nonce-less strict-dynamic (it breaks Next.js hydration)', () => {
    expect(buildCsp()).not.toContain('strict-dynamic');
  });

  it('is strict by default', () => {
    const csp = buildCsp();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain('upgrade-insecure-requests');
    expect(csp).not.toContain('unsafe-eval');
  });

  it('adds dev, wasm and worker allowances only when asked', () => {
    const csp = buildCsp({ dev: true, wasm: true, workers: true });
    expect(csp).toMatch(/script-src [^;]*'unsafe-eval'/);
    expect(csp).toMatch(/script-src [^;]*'wasm-unsafe-eval'/);
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it('extends and overrides directives without duplicates', () => {
    const csp = buildCsp({
      extend: { 'connect-src': ['wss:', "'self'"] },
      override: { 'img-src': ["'self'"] },
    });
    expect(csp).toContain("connect-src 'self' https: wss:");
    expect(csp).toContain("img-src 'self'");
    expect(csp).not.toMatch(/img-src [^;]*data:/);
  });
});

describe('createSecurityHeaders', () => {
  it('ships the hardening headers and HSTS in production', () => {
    const h = createSecurityHeaders();
    expect(header(h, 'X-Content-Type-Options')).toBe('nosniff');
    expect(header(h, 'Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(header(h, 'Strict-Transport-Security')).toBe(
      'max-age=63072000; includeSubDomains; preload',
    );
    expect(header(h, 'Cross-Origin-Embedder-Policy')).toBeUndefined();
  });

  it('omits HSTS in dev and supports report-only + cross-origin isolation', () => {
    const h = createSecurityHeaders({ dev: true, reportOnly: true, crossOriginIsolated: true });
    expect(header(h, 'Strict-Transport-Security')).toBeUndefined();
    expect(header(h, 'Content-Security-Policy')).toBeUndefined();
    expect(header(h, 'Content-Security-Policy-Report-Only')).toBeDefined();
    expect(header(h, 'Cross-Origin-Embedder-Policy')).toBe('require-corp');
  });

  it('adapts to Next.js headers()', async () => {
    const [rule] = await nextHeaders();
    expect(rule?.source).toBe('/(.*)');
    expect(rule?.headers.length).toBeGreaterThan(5);
  });
});
