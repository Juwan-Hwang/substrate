/**
 * Accessibility gate — every key page must have zero WCAG 2.2 A/AA violations
 * as detected by axe-core, in both colour schemes.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function firstLogPath(request: import('@playwright/test').APIRequestContext) {
  const xml = await (await request.get('/sitemap.xml')).text();
  return xml.match(/<loc>https:\/\/[^/]+(\/logs\/[^<]+)<\/loc>/)?.[1] ?? '/';
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test('home page has no axe violations', async ({ page }) => {
      await page.goto('/');
      const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });

    test('article page has no axe violations', async ({ page, request }) => {
      await page.goto(await firstLogPath(request));
      const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  });
}
