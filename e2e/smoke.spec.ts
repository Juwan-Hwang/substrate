/**
 * E2E smoke tests — the home page renders, hydrates, and ships its security
 * headers without tripping its own Content-Security-Policy.
 */
import { expect, test } from '@playwright/test';

test('home page hydrates without CSP violations', async ({ page }) => {
  const violations: string[] = [];
  const consoleErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations ??= [];
      (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
        `${e.violatedDirective} ${e.blockedURI}`,
      );
    });
  });

  const response = await page.goto('/');
  expect(response?.status()).toBe(200);

  const headers = response?.headers() ?? {};
  expect(headers['content-security-policy']).toContain("default-src 'self'");
  expect(headers['x-content-type-options']).toBe('nosniff');

  // Next.js exposes `window.next` once its client runtime has executed.
  await expect.poll(() => page.evaluate(() => 'next' in window)).toBe(true);

  violations.push(
    ...(await page.evaluate(
      () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? [],
    )),
  );
  expect(violations, 'CSP violations').toEqual([]);
  expect(consoleErrors.filter((e) => /Content Security Policy/i.test(e))).toEqual([]);
});

test('unknown routes return the not-found page', async ({ page }) => {
  const response = await page.goto('/this-route-does-not-exist');
  expect(response?.status()).toBe(404);
});

test('health endpoint reports pass as application/health+json', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('application/health+json');
  expect(res.headers()['cache-control']).toContain('no-store');
  expect(await res.json()).toMatchObject({ status: 'pass', serviceId: 'northstar' });
});

test('vitals endpoint accepts beacons and rejects garbage', async ({ request }) => {
  const ok = await request.post('/api/vitals', {
    data: [{ name: 'LCP', value: 900, id: 'v1', rating: 'good', route: '/' }],
  });
  expect(ok.status()).toBe(204);
  const bad = await request.post('/api/vitals', {
    data: Buffer.from('{'),
    headers: { 'content-type': 'application/json' },
  });
  expect(bad.status()).toBe(400);
});
