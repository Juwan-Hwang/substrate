/**
 * Locale negotiation (RFC 4647 "lookup" over RFC 9110 Accept-Language).
 * Runs anywhere `Request`/`Headers` exist: Node, Bun, Workers, Next middleware.
 */

export type LocaleRange = { tag: string; q: number };

/** Parse an Accept-Language header into ranges sorted by quality (stable). */
export function parseAcceptLanguage(header: string | null | undefined): LocaleRange[] {
  if (!header) return [];
  return header
    .split(',')
    .map((part, index) => {
      const [rawTag = '', ...params] = part.trim().split(';');
      const qParam = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const q = qParam ? Number(qParam.slice(2)) : 1;
      return { tag: rawTag.trim(), q: Number.isFinite(q) ? Math.min(1, Math.max(0, q)) : 0, index };
    })
    .filter((r) => r.tag && r.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index)
    .map(({ tag, q }) => ({ tag, q }));
}

function canonical(tag: string): string {
  try {
    return Intl.getCanonicalLocales(tag)[0] ?? tag;
  } catch {
    return tag;
  }
}

/**
 * Pick the best supported locale for the requested ranges.
 * Exact match first, then progressively truncated prefixes (`zh-Hant-TW` →
 * `zh-Hant` → `zh`), then a supported locale sharing the requested language.
 */
export function negotiateLocale<const L extends string>(
  requested: readonly string[],
  supported: readonly L[],
  fallback: L,
): L {
  const byLower = new Map(supported.map((s) => [canonical(s).toLowerCase(), s]));
  for (const range of requested) {
    if (range === '*') return fallback;
    const parts = canonical(range).toLowerCase().split('-');
    while (parts.length) {
      const hit = byLower.get(parts.join('-'));
      if (hit) return hit;
      parts.pop();
    }
    const language = canonical(range).toLowerCase().split('-')[0];
    const sibling = supported.find((s) => canonical(s).toLowerCase().split('-')[0] === language);
    if (sibling) return sibling;
  }
  return fallback;
}

export type LocaleFromRequestOptions<L extends string> = {
  locales: readonly L[];
  defaultLocale: L;
  /** Cookie that stores an explicit user choice. Default `locale`. */
  cookie?: string | false;
  /** Read the first path segment (`/ja/posts`) as the locale. Default true. */
  pathPrefix?: boolean;
};

/**
 * Resolve the locale for a request: path prefix → cookie → Accept-Language →
 * default. Returns the locale and whether the path already carried it.
 */
export function localeFromRequest<const L extends string>(
  request: Request,
  options: LocaleFromRequestOptions<L>,
): { locale: L; source: 'path' | 'cookie' | 'header' | 'default' } {
  const { locales, defaultLocale, cookie = 'locale', pathPrefix = true } = options;

  if (pathPrefix) {
    const segment = new URL(request.url).pathname.split('/')[1] ?? '';
    const hit = locales.find((l) => l.toLowerCase() === segment.toLowerCase());
    if (hit) return { locale: hit, source: 'path' };
  }

  if (cookie) {
    const value = request.headers
      .get('cookie')
      ?.split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${cookie}=`))
      ?.slice(cookie.length + 1);
    const hit =
      value && locales.find((l) => l.toLowerCase() === decodeURIComponent(value).toLowerCase());
    if (hit) return { locale: hit, source: 'cookie' };
  }

  const ranges = parseAcceptLanguage(request.headers.get('accept-language')).map((r) => r.tag);
  if (ranges.length) {
    return { locale: negotiateLocale(ranges, locales, defaultLocale), source: 'header' };
  }
  return { locale: defaultLocale, source: 'default' };
}
