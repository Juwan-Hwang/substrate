/**
 * @substrate-platform/site/seo — sitemap, robots and structured data.
 *
 * Framework-agnostic builders whose output matches Next.js' `MetadataRoute`
 * shapes, so they drop straight into `app/sitemap.ts` / `app/robots.ts`:
 *
 * ```ts
 * // app/sitemap.ts
 * import { createSitemap } from '@substrate-platform/site/seo';
 * export default () => createSitemap('https://example.com', [
 *   { path: '/', priority: 1 },
 *   ...posts.map((p) => ({ path: `/posts/${p.slug}`, lastModified: p.updatedAt })),
 * ]);
 *
 * // app/robots.ts
 * import { createRobots } from '@substrate-platform/site/seo';
 * export default () => createRobots('https://example.com', { blockAiTraining: true });
 * ```
 *
 * JSON-LD helpers produce schema.org objects; render them with
 * `serializeJsonLd()` inside `<script type="application/ld+json">`, which
 * escapes `<` so content can never break out of the script element.
 */

export type ChangeFrequency =
  | 'always'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'never';

export type SitemapInput = {
  /** Absolute path beginning with `/`, or a full URL on the same origin. */
  path: string;
  lastModified?: Date | string;
  changeFrequency?: ChangeFrequency;
  /** 0.0–1.0 */
  priority?: number;
  /** hreflang alternates: `{ 'en-US': '/en/post', ja: '/ja/post' }`. */
  alternates?: Record<string, string>;
};

export type SitemapEntry = {
  url: string;
  lastModified?: Date | string;
  changeFrequency?: ChangeFrequency;
  priority?: number;
  alternates?: { languages: Record<string, string> };
};

function absolute(origin: string, path: string): string {
  const base = new URL(origin);
  const url = new URL(path, base);
  if (url.origin !== base.origin) {
    throw new Error(`Sitemap/robots URL "${path}" is not on ${base.origin}`);
  }
  return url.toString();
}

/**
 * Build a sitemap. Paths are resolved against `origin`, de-duplicated, and
 * priorities are clamped to the 0–1 range.
 */
export function createSitemap(origin: string, entries: readonly SitemapInput[]): SitemapEntry[] {
  const seen = new Set<string>();
  const result: SitemapEntry[] = [];
  for (const entry of entries) {
    const url = absolute(origin, entry.path);
    if (seen.has(url)) continue;
    seen.add(url);
    const item: SitemapEntry = { url };
    if (entry.lastModified !== undefined) item.lastModified = entry.lastModified;
    if (entry.changeFrequency !== undefined) item.changeFrequency = entry.changeFrequency;
    if (entry.priority !== undefined) item.priority = Math.min(1, Math.max(0, entry.priority));
    if (entry.alternates) {
      item.alternates = {
        languages: Object.fromEntries(
          Object.entries(entry.alternates).map(([lang, path]) => [lang, absolute(origin, path)]),
        ),
      };
    }
    result.push(item);
  }
  return result;
}

/** User agents of AI training crawlers (not search engines). */
export const AI_TRAINING_CRAWLERS = [
  'GPTBot',
  'Google-Extended',
  'ClaudeBot',
  'anthropic-ai',
  'CCBot',
  'Applebot-Extended',
  'Bytespider',
  'Meta-ExternalAgent',
  'PerplexityBot',
  'Amazonbot',
] as const;

export type RobotsRule = {
  userAgent: string | string[];
  allow?: string | string[];
  disallow?: string | string[];
  crawlDelay?: number;
};

export type RobotsOptions = {
  /** Paths hidden from all crawlers (e.g. `/api/`, `/console/`). */
  disallow?: string[];
  /** Opt out of AI-training crawlers while staying in search. Default false. */
  blockAiTraining?: boolean;
  /** Extra rules appended after the defaults. */
  rules?: RobotsRule[];
  /** Sitemap path(s). Default `/sitemap.xml`. Pass `[]` to omit. */
  sitemaps?: string[];
};

export type Robots = { rules: RobotsRule[]; sitemap?: string[]; host?: string };

/** Build robots rules (Next.js `MetadataRoute.Robots` compatible). */
export function createRobots(origin: string, options: RobotsOptions = {}): Robots {
  const rules: RobotsRule[] = [
    {
      userAgent: '*',
      allow: '/',
      ...(options.disallow?.length ? { disallow: options.disallow } : {}),
    },
  ];
  if (options.blockAiTraining) {
    rules.push({ userAgent: [...AI_TRAINING_CRAWLERS], disallow: '/' });
  }
  rules.push(...(options.rules ?? []));

  const sitemaps = (options.sitemaps ?? ['/sitemap.xml']).map((p) => absolute(origin, p));
  return {
    rules,
    host: new URL(origin).host,
    ...(sitemaps.length ? { sitemap: sitemaps } : {}),
  };
}

// ── JSON-LD ──────────────────────────────────────────────────────────

export type JsonLd = { '@context': 'https://schema.org'; '@type': string } & Record<
  string,
  unknown
>;

export function websiteJsonLd(site: {
  name: string;
  url: string;
  description?: string;
  /** URL template with `{search_term_string}` for a sitelinks search box. */
  searchUrl?: string;
}): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: site.name,
    url: site.url,
    ...(site.description ? { description: site.description } : {}),
    ...(site.searchUrl
      ? {
          potentialAction: {
            '@type': 'SearchAction',
            target: { '@type': 'EntryPoint', urlTemplate: site.searchUrl },
            'query-input': 'required name=search_term_string',
          },
        }
      : {}),
  };
}

export function personJsonLd(person: {
  name: string;
  url?: string;
  image?: string;
  jobTitle?: string;
  /** Profile URLs (GitHub, Mastodon, LinkedIn…). */
  sameAs?: string[];
}): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    ...person,
  };
}

export function articleJsonLd(article: {
  headline: string;
  url: string;
  datePublished: Date | string;
  dateModified?: Date | string;
  description?: string;
  image?: string | string[];
  author: { name: string; url?: string };
  keywords?: string[];
}): JsonLd {
  const iso = (d: Date | string) => (d instanceof Date ? d.toISOString() : d);
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: article.headline.slice(0, 110),
    url: article.url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': article.url },
    datePublished: iso(article.datePublished),
    dateModified: iso(article.dateModified ?? article.datePublished),
    author: { '@type': 'Person', ...article.author },
    ...(article.description ? { description: article.description } : {}),
    ...(article.image ? { image: article.image } : {}),
    ...(article.keywords?.length ? { keywords: article.keywords.join(', ') } : {}),
  };
}

export function breadcrumbJsonLd(items: ReadonlyArray<{ name: string; url: string }>): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/**
 * Serialise JSON-LD for `<script type="application/ld+json">`.
 * Escapes `<`, `>`, `&` and line separators so user content cannot close the
 * script element or break parsing.
 */
export function serializeJsonLd(data: JsonLd | JsonLd[]): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
