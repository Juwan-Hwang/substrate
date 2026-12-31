/**
 * Regression guard: the main entry must not reach the optional vendor peers.
 * Turbopack resolves every `import()` it sees, so a barrel that re-exports
 * `./integrations` breaks the build of apps without `@sentry/nextjs` /
 * `posthog-node` installed.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf-8');

describe('observability entry points', () => {
  it('main entry does not import the optional vendor integrations', () => {
    expect(read('index.ts')).not.toMatch(/from '\.\/integrations'/);
  });

  it('integrations are exposed on their own subpath', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8'));
    expect(pkg.exports['./integrations']).toBeDefined();
  });
});
