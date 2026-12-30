/**
 * `substrate add <feature>` — add a platform capability to an existing site.
 *
 * Each recipe writes a small set of files (never overwriting unless
 * `force`) and adds the matching @substrate-platform/* dependency, reusing
 * the version spec the site already uses (`workspace:*` inside the monorepo,
 * `^x.y.z` / dist-tag outside). Idempotent: running a recipe twice is a no-op.
 *
 * Zero dependencies — Node/Bun builtins only.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

export type Recipe = {
  description: string;
  /** Platform packages to depend on (without the @substrate-platform/ scope). */
  packages: string[];
  /** Files relative to the app root (`src/` is prefixed automatically when the site uses it). */
  files: Record<string, string>;
  /** Manual follow-up shown after the files are written. */
  next?: string[];
};

export const RECIPES = {
  health: {
    description: 'Readiness/liveness endpoint at /api/health (application/health+json)',
    packages: ['observability'],
    files: {
      'app/api/health/route.ts': `import { createHealthHandler } from '@substrate-platform/observability/health';

// Add readiness checks for your dependencies, e.g.
//   checks: { database: () => db.execute(sql\`select 1\`) }
// Use /api/health?probe=live for liveness (skips checks).
const handler = createHealthHandler({});

export const GET = handler;
export const HEAD = handler;
`,
    },
    next: ['Point your platform health check at /api/health (liveness: /api/health?probe=live).'],
  },
  vitals: {
    description: 'Core Web Vitals → OpenTelemetry (client reporter + /api/vitals)',
    packages: ['observability'],
    files: {
      'app/api/vitals/route.ts': `import { createVitalsHandler } from '@substrate-platform/observability/vitals';

export const POST = createVitalsHandler();
`,
      'components/web-vitals.tsx': `'use client';

import { reportWebVital } from '@substrate-platform/observability/vitals';
import { useReportWebVitals } from 'next/web-vitals';

/** Render once in the root layout to stream Web Vitals to /api/vitals. */
export function WebVitals() {
  useReportWebVitals(reportWebVital);
  return null;
}
`,
    },
    next: [
      'Render <WebVitals /> inside <body> in app/layout.tsx.',
      'Start OTel in instrumentation.ts (startOTEL) so the histograms are exported.',
    ],
  },
  i18n: {
    description: 'Type-safe ICU messages with locale negotiation and hreflang',
    packages: ['i18n'],
    files: {
      'lib/i18n.ts': `import { createI18n } from '@substrate-platform/i18n';

const en = {
  nav: { home: 'Home' },
  posts: { count: '{n, plural, =0 {No posts} one {# post} other {# posts}}' },
} as const;

export const i18n = createI18n({
  defaultLocale: 'en',
  messages: {
    en,
    // Other locales may be partial; missing keys fall back to 'en'.
    ja: { nav: { home: 'ホーム' } },
  },
});

export type Locale = (typeof i18n.locales)[number];
`,
    },
    next: [
      "Resolve the locale per request with localeFromRequest() from '@substrate-platform/i18n/negotiate'.",
      'Use i18n.alternates(path) for hreflang links in metadata and sitemaps.',
    ],
  },
  seo: {
    description: 'sitemap.xml and robots.txt (with AI-crawler controls)',
    packages: ['site'],
    files: {
      'app/sitemap.ts': `import { createSitemap } from '@substrate-platform/site/seo';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export default function sitemap() {
  return createSitemap(SITE_URL, [{ path: '/', changeFrequency: 'weekly', priority: 1 }]);
}
`,
      'app/robots.ts': `import { createRobots } from '@substrate-platform/site/seo';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export default function robots() {
  return createRobots(SITE_URL, { disallow: ['/api/'], blockAiTraining: false });
}
`,
    },
  },
} satisfies Record<string, Recipe>;

export type Feature = keyof typeof RECIPES;

export type AddOptions = {
  feature: Feature;
  /** Site root (directory containing package.json). */
  cwd: string;
  force?: boolean;
  dryRun?: boolean;
};

export type AddResult = {
  written: string[];
  skipped: string[];
  dependencies: Record<string, string>;
  next: string[];
};

const SCOPE = '@substrate-platform/';

/** Pick the version spec for new platform deps from the ones the site already has. */
export function inferPlatformSpec(pkg: {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}): string {
  const all = { ...pkg.devDependencies, ...pkg.dependencies };
  const existing = Object.entries(all).find(([name]) => name.startsWith(SCOPE));
  return existing?.[1] ?? 'latest';
}

export function addFeature(options: AddOptions): AddResult {
  const recipe: Recipe = RECIPES[options.feature];
  if (!recipe) {
    throw new Error(
      `Unknown feature "${options.feature}". Available: ${Object.keys(RECIPES).join(', ')}`,
    );
  }

  const pkgPath = join(options.cwd, 'package.json');
  if (!existsSync(pkgPath)) throw new Error(`No package.json in ${options.cwd}`);
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  const base = existsSync(join(options.cwd, 'src', 'app')) ? join(options.cwd, 'src') : options.cwd;
  const result: AddResult = { written: [], skipped: [], dependencies: {}, next: recipe.next ?? [] };

  for (const [file, contents] of Object.entries(recipe.files)) {
    const target = join(base, file);
    const rel = relative(options.cwd, target);
    if (existsSync(target) && !options.force) {
      result.skipped.push(rel);
      continue;
    }
    if (!options.dryRun) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, contents);
    }
    result.written.push(rel);
  }

  const spec = inferPlatformSpec(pkg);
  const deps = { ...pkg.dependencies };
  for (const name of recipe.packages) {
    const full = `${SCOPE}${name}`;
    if (!deps[full]) {
      deps[full] = spec;
      result.dependencies[full] = spec;
    }
  }
  if (Object.keys(result.dependencies).length && !options.dryRun) {
    pkg.dependencies = Object.fromEntries(
      Object.entries(deps).sort(([a], [b]) => a.localeCompare(b)),
    );
    writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  }

  return result;
}
