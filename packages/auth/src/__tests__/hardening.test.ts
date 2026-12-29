import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  base64UrlEncode,
  createDevelopmentIdentityProvider,
  createInMemoryRateLimiter,
  createLoginHandler,
  createLogoutHandler,
  createSessionIssuer,
  createStaticTokenIdentityProvider,
  deriveSessionKey,
  hmacSha256,
} from '../index';

const secret = 'correct-horse-battery-staple';

async function loginCookie(handler: (r: Request) => Promise<Response>): Promise<string> {
  const res = await handler(
    new Request('http://localhost/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: secret }),
    }),
  );
  expect(res.status).toBe(200);
  const setCookie = res.headers.get('set-cookie') ?? '';
  return setCookie.split(';')[0] ?? '';
}

describe('development provider hardening', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('never grants access in production, even for a loopback Host', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const provider = createDevelopmentIdentityProvider();
    expect(await provider.resolve(new Request('http://localhost:3000/admin'))).toBeNull();
  });

  it('denies loopback requests that were relayed by a proxy', async () => {
    const provider = createDevelopmentIdentityProvider();
    const req = new Request('http://localhost:3000/admin', {
      headers: { 'x-forwarded-for': '203.0.113.9' },
    });
    expect(await provider.resolve(req)).toBeNull();
  });
});

describe('session signing key separation', () => {
  it('does not sign sessions with the raw admin secret', async () => {
    const payload = base64UrlEncode(
      JSON.stringify({ subject: 'admin', iat: 0, exp: 9_999_999_999, nonce: 'x' }),
    );
    const forged = `${payload}.${await hmacSha256(secret, payload)}`;
    const provider = createStaticTokenIdentityProvider(secret);
    const req = new Request('http://localhost/', {
      headers: { cookie: `substrate_session=${forged}` },
    });
    expect(await provider.resolve(req)).toBeNull();
  });

  it('round-trips a login cookie through the default provider', async () => {
    const cookie = await loginCookie(createLoginHandler({ secret }));
    const provider = createStaticTokenIdentityProvider(secret);
    const identity = await provider.resolve(
      new Request('http://localhost/', { headers: { cookie } }),
    );
    expect(identity?.mechanism).toBe('cookie-session');
  });

  it('honours a dedicated sessionSecret on both sides', async () => {
    const sessionSecret = 'a-separate-high-entropy-session-key-0123456789';
    const cookie = await loginCookie(createLoginHandler({ secret, sessionSecret }));
    const matching = createStaticTokenIdentityProvider(secret, { sessionSecret });
    const mismatched = createStaticTokenIdentityProvider(secret);
    const req = () => new Request('http://localhost/', { headers: { cookie } });
    expect(await matching.resolve(req())).not.toBeNull();
    expect(await mismatched.resolve(req())).toBeNull();
  });

  it('derives a stable key that differs from the secret', () => {
    expect(deriveSessionKey(secret)).toBe(deriveSessionKey(secret));
    expect(deriveSessionKey(secret)).not.toContain(secret);
  });
});

describe('session token validation', () => {
  it('rejects tokens with an issued-at time in the future', async () => {
    const key = 'k'.repeat(32);
    const now = Math.floor(Date.now() / 1000);
    const payload = base64UrlEncode(
      JSON.stringify({ subject: 'admin', iat: now + 3600, exp: now + 7200, nonce: 'n' }),
    );
    const token = `${payload}.${await hmacSha256(key, payload)}`;
    expect(await createSessionIssuer(key).verify(token)).toBeNull();
  });

  it('rejects non-object payloads', async () => {
    const key = 'k'.repeat(32);
    const payload = base64UrlEncode('null');
    const token = `${payload}.${await hmacSha256(key, payload)}`;
    expect(await createSessionIssuer(key).verify(token)).toBeNull();
  });
});

describe('in-memory rate limiter bounds', () => {
  it('keeps memory bounded under a flood of distinct keys', async () => {
    const limiter = createInMemoryRateLimiter({ maxAttempts: 1, maxKeys: 3 });
    for (let i = 0; i < 100; i++) await limiter.recordFailure(`ip-${i}`);
    // Oldest keys were evicted, newest are still limited.
    expect((await limiter.check('ip-0')).allowed).toBe(true);
    expect((await limiter.check('ip-99')).allowed).toBe(false);
  });
});

describe('cookie attributes', () => {
  it('forces Secure when SameSite=None', async () => {
    const res = await createLoginHandler({ secret, sameSite: 'None', secureCookie: false })(
      new Request('http://localhost/api/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: secret }),
      }),
    );
    expect(res.headers.get('set-cookie')).toContain('Secure');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('clears the cookie with matching attributes on logout', async () => {
    const res = await createLogoutHandler({ secureCookie: true, sameSite: 'Strict' })(
      new Request('http://localhost/api/logout', { method: 'POST' }),
    );
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('Max-Age=0');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Secure');
  });
});
