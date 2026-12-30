import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addFeature, inferPlatformSpec, RECIPES } from '../add';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'substrate-add-'));
  mkdirSync(join(dir, 'src', 'app'), { recursive: true });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: 'site',
      dependencies: { '@substrate-platform/site': '^0.3.0', next: '16.0.0' },
    }),
  );
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const pkg = () => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8'));

describe('substrate add', () => {
  it('writes recipe files under src/ and adds deps with the existing spec', () => {
    const result = addFeature({ feature: 'health', cwd: dir });
    expect(result.written).toEqual(['src/app/api/health/route.ts']);
    expect(readFileSync(join(dir, 'src/app/api/health/route.ts'), 'utf-8')).toContain(
      'createHealthHandler',
    );
    expect(pkg().dependencies['@substrate-platform/observability']).toBe('^0.3.0');
  });

  it('is idempotent and never overwrites without --force', () => {
    addFeature({ feature: 'health', cwd: dir });
    writeFileSync(join(dir, 'src/app/api/health/route.ts'), 'custom');
    const again = addFeature({ feature: 'health', cwd: dir });
    expect(again.written).toEqual([]);
    expect(again.skipped).toEqual(['src/app/api/health/route.ts']);
    expect(again.dependencies).toEqual({});
    expect(readFileSync(join(dir, 'src/app/api/health/route.ts'), 'utf-8')).toBe('custom');
    expect(addFeature({ feature: 'health', cwd: dir, force: true }).written).toHaveLength(1);
  });

  it('supports dry runs and app/ without src/', () => {
    rmSync(join(dir, 'src'), { recursive: true });
    const result = addFeature({ feature: 'vitals', cwd: dir, dryRun: true });
    expect(result.written).toEqual(['app/api/vitals/route.ts', 'components/web-vitals.tsx']);
    expect(pkg().dependencies['@substrate-platform/observability']).toBeUndefined();
  });

  it('rejects unknown features and missing package.json', () => {
    // @ts-expect-error — invalid feature
    expect(() => addFeature({ feature: 'nope', cwd: dir })).toThrow(/Unknown feature/);
    expect(() => addFeature({ feature: 'seo', cwd: join(dir, 'missing') })).toThrow(
      /No package.json/,
    );
  });

  it('infers workspace specs inside the monorepo', () => {
    expect(inferPlatformSpec({ dependencies: { '@substrate-platform/ui': 'workspace:*' } })).toBe(
      'workspace:*',
    );
    expect(inferPlatformSpec({})).toBe('latest');
  });

  it('every recipe only references real platform packages', () => {
    for (const recipe of Object.values(RECIPES)) {
      for (const source of Object.values(recipe.files) as string[]) {
        for (const [, name] of source.matchAll(/@substrate-platform\/([a-z0-9-]+)/g)) {
          expect(recipe.packages).toContain(name);
        }
      }
    }
  });
});
