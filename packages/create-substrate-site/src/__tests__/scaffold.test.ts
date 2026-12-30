import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scaffoldSite } from '../scaffold';
import type { ScaffoldOptions } from '../types';

let root: string;
let templateDir: string;

function put(rel: string, content: string): void {
  const p = join(templateDir, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
}

function read(target: string, rel: string): string {
  return readFileSync(join(target, rel), 'utf-8');
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  root = mkdtempSync(join(tmpdir(), 'substrate-scaffold-'));
  templateDir = join(root, 'northstar');
  put(
    'package.json',
    JSON.stringify({
      name: 'northstar',
      version: '9.9.9',
      license: 'MIT',
      dependencies: {
        '@substrate-platform/site': 'workspace:*',
        '@substrate-platform/other': 'workspace:*',
        react: '19.3.0-canary',
        next: '^16.0.0',
      },
      devDependencies: { typescript: '^6.0.0' },
    }),
  );
  put(
    'src/app/layout.tsx',
    'features: minimalSiteFeatures; title: "Northstar"; url: https://northstar.example.com',
  );
  put(
    'src/app/page.tsx',
    "import { logs } from '@/lib/logs'\nlogs.map((log) => '/logs/' + log)\nMission Logs",
  );
  put('src/instrumentation.ts', "featurePreset: 'minimal', serviceName: 'northstar'");
  put('src/app/globals.css', '--accent: #d4a052; /* Northstar */');
  put('src/app/api/og/route.tsx', '<div>N</div> Northstar #d4a052');
  put(
    'src/app/logs/[slug]/page.tsx',
    'export default function LogPage() { return getLog(); } // MissionLog',
  );
  put(
    'src/lib/logs.ts',
    '/**\n * Static mission log corpus for the Northstar example site.\n *\n * Northstar is fictional.\n */\n\nexport const logs: MissionLog[] = [];',
  );
  put('src/app/archive/page.tsx', 'Search every mission log in logs');
  put('src/app/archive/search.tsx', "Search mission logs href='/logs/'");
  put(
    'next.config.ts',
    '// Northstar is a fully independent consumer of the Substrate platform, built entirely on platform primitives.\nexport default {};',
  );
  put('tsconfig.json', '{"extends":"../../tsconfig.base.json"}');
  put('next-env.d.ts', '// generated');
  put('src/__tests__/search.test.ts', 'Northstar corpus mission log');
  put('node_modules/junk/index.js', 'x');
  put('.next/cache', 'x');
  put('tsconfig.tsbuildinfo', '{}');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.restoreAllMocks();
});

function opts(overrides: Partial<ScaffoldOptions> = {}): ScaffoldOptions {
  return {
    name: 'My Site',
    preset: 'graphics',
    contentModel: 'article',
    author: 'Alice',
    siteUrl: 'https://alice.dev',
    channel: 'canary',
    templateDir,
    targetDir: join(root, 'out'),
    standalone: false,
    ...overrides,
  };
}

describe('scaffoldSite (monorepo mode)', () => {
  it('copies the template, skipping build artifacts, and rewrites branding', () => {
    const result = scaffoldSite(opts());
    const out = result.targetDir;
    expect(result).toEqual({
      targetDir: out,
      slug: 'my-site',
      substrateVersion: 'canary',
      standalone: false,
    });

    expect(existsSync(join(out, 'node_modules'))).toBe(false);
    expect(existsSync(join(out, '.next'))).toBe(false);
    expect(existsSync(join(out, 'tsconfig.tsbuildinfo'))).toBe(false);
    expect(existsSync(join(out, 'next-env.d.ts'))).toBe(false);

    const pkg = JSON.parse(read(out, 'package.json'));
    expect(pkg).toMatchObject({
      name: 'my-site',
      version: '0.1.0',
      private: true,
      author: 'Alice',
    });
    expect(pkg.license).toBeUndefined();
    // Monorepo mode keeps workspace deps untouched.
    expect(pkg.dependencies['@substrate-platform/site']).toBe('workspace:*');
    expect(pkg.dependencies.react).toBe('19.3.0-canary');

    const layout = read(out, 'src/app/layout.tsx');
    expect(layout).toContain('graphicsLabFeatures');
    expect(layout).toContain('My Site');
    expect(layout).toContain('alice.dev');
    expect(layout).not.toContain('Northstar');

    const page = read(out, 'src/app/page.tsx');
    expect(page).toContain("import { articles } from '@/lib/articles'");
    expect(page).toContain('articles.map((article)');
    expect(page).toContain('/articles/');
    expect(page).toContain('Articles');

    expect(read(out, 'src/instrumentation.ts')).toBe(
      "featurePreset: 'graphics', serviceName: 'my-site'",
    );
    expect(read(out, 'src/app/globals.css')).toBe('--accent: #7c8ba0; /* My Site */');
    expect(read(out, 'src/app/api/og/route.tsx')).toBe('<div>M</div> My Site #7c8ba0');

    // logs/ is renamed to the content noun and its identifiers rewritten.
    expect(existsSync(join(out, 'src/app/logs'))).toBe(false);
    expect(read(out, 'src/app/articles/[slug]/page.tsx')).toBe(
      'export default function ArticlePage() { return getArticle(); } // Article',
    );
    expect(existsSync(join(out, 'src/lib/logs.ts'))).toBe(false);
    expect(read(out, 'src/lib/articles.ts')).toBe(
      '/** Static articles corpus for My Site. */\n\nexport const articles: Article[] = [];',
    );
    expect(read(out, 'src/app/archive/page.tsx')).toBe('Search every article in articles');
    expect(read(out, 'src/app/archive/search.tsx')).toBe("Search articles href='/articles/'");
    expect(read(out, 'next.config.ts')).toContain('// My Site is built on the Substrate platform.');
    expect(read(out, 'tsconfig.json')).toContain('tsconfig.base.json');
    expect(read(out, 'src/__tests__/search.test.ts')).toBe('My Site corpus article');

    const env = read(out, '.env.example');
    expect(env).toContain('NEXT_PUBLIC_SITE_URL=https://alice.dev');
    expect(env).toContain('NEXT_PUBLIC_SITE_NAME=My Site');
    const readme = read(out, 'README.md');
    expect(readme).toContain('# My Site');
    expect(readme).toContain('WebGPU');
    expect(readme).toContain('`src/lib/articles.ts`');
    expect(readme).not.toContain('Substrate dist-tag');
  });

  it('refuses to overwrite an existing target directory', () => {
    mkdirSync(join(root, 'out'));
    expect(() => scaffoldSite(opts())).toThrow(/already exists/);
  });

  it('uses generic content names for the generic model', () => {
    const { targetDir } = scaffoldSite(opts({ contentModel: 'generic' }));
    expect(read(targetDir, 'src/lib/content.ts')).toContain('ContentEntry[]');
    expect(existsSync(join(targetDir, 'src/app/content/[slug]/page.tsx'))).toBe(true);
  });
});

describe('scaffoldSite (standalone mode)', () => {
  it('pins platform deps, normalises stable versions and rewrites configs', () => {
    const { targetDir, substrateVersion } = scaffoldSite(
      opts({ standalone: true, version: '0.2.0', name: 'solo' }),
    );
    expect(substrateVersion).toBe('^0.2.0');
    const pkg = JSON.parse(read(targetDir, 'package.json'));
    expect(pkg.dependencies['@substrate-platform/site']).toBe('^0.2.0');
    // Non-platform workspace packages are left alone.
    expect(pkg.dependencies['@substrate-platform/other']).toBe('workspace:*');
    expect(pkg.dependencies.react).toBe('^19.0.0');
    expect(pkg.dependencies.next).toBe('^16.0.0');
    // Existing devDeps win; missing ones are injected.
    expect(pkg.devDependencies.typescript).toBe('^6.0.0');
    expect(pkg.devDependencies['@types/node']).toBe('^22.0.0');

    const tsconfig = JSON.parse(read(targetDir, 'tsconfig.json'));
    expect(tsconfig.extends).toBeUndefined();
    expect(tsconfig.compilerOptions.paths).toEqual({ '@/*': ['./src/*'] });

    const nextConfig = read(targetDir, 'next.config.ts');
    expect(nextConfig).toContain('Next.js 16 configuration for Solo.');
    expect(nextConfig).toContain('nextHeaders({ dev: isDev })');

    expect(read(targetDir, 'README.md')).toContain('(Substrate pinned ^0.2.0)');
  });

  it('injects devDependencies when the template has none and tolerates missing files', () => {
    rmSync(join(templateDir, 'tsconfig.json'));
    rmSync(join(templateDir, 'src/lib/logs.ts'));
    rmSync(join(templateDir, 'src/app/logs/[slug]/page.tsx'));
    writeFileSync(
      join(templateDir, 'package.json'),
      JSON.stringify({ name: 'n', dependencies: { '@substrate-platform/ui': 'workspace:*' } }),
    );
    const { targetDir } = scaffoldSite(opts({ standalone: true, channel: 'latest' }));
    const pkg = JSON.parse(read(targetDir, 'package.json'));
    expect(pkg.dependencies['@substrate-platform/ui']).toBe('latest');
    expect(pkg.devDependencies).toEqual({ typescript: '^7.0.2', '@types/node': '^22.0.0' });
    expect(existsSync(join(targetDir, 'tsconfig.json'))).toBe(false);
    expect(existsSync(join(targetDir, 'src/app/logs'))).toBe(false);
    expect(read(targetDir, 'README.md')).toContain('(Substrate dist-tag latest)');
  });

  it('skips package.json rewriting when the template has none', () => {
    rmSync(join(templateDir, 'package.json'));
    rmSync(join(templateDir, 'src/app/logs'), { recursive: true });
    const { targetDir } = scaffoldSite(opts({ standalone: true }));
    expect(existsSync(join(targetDir, 'package.json'))).toBe(false);
    expect(existsSync(join(targetDir, 'README.md'))).toBe(true);
  });
});
