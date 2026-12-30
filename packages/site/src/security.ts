/**
 * @substrate-platform/site/security — production security headers as code.
 *
 * One audited source of truth for the Content-Security-Policy and the rest of
 * the hardening headers, instead of a hand-copied block in every
 * `next.config.ts`. Framework-agnostic: returns plain `{ key, value }` pairs,
 * with a `nextHeaders()` adapter for Next.js `headers()`.
 *
 * ```ts
 * // next.config.ts
 * import { nextHeaders } from '@substrate-platform/site/security';
 *
 * export default {
 *   headers: () => nextHeaders({ dev: process.env.NODE_ENV !== 'production' }),
 * };
 * ```
 *
 * Defaults are strict and verified by the E2E suite (the page hydrates with
 * zero CSP violations). Notably the script policy does NOT use
 * `'strict-dynamic'`: without per-request nonces it blocks Next.js' inline
 * bootstrap scripts and breaks hydration.
 */

export type CspDirectiveName =
  | 'default-src'
  | 'script-src'
  | 'style-src'
  | 'img-src'
  | 'font-src'
  | 'connect-src'
  | 'media-src'
  | 'frame-src'
  | 'worker-src'
  | 'manifest-src'
  | 'frame-ancestors'
  | 'base-uri'
  | 'form-action'
  | 'object-src'
  | 'report-uri'
  | 'report-to'
  | 'upgrade-insecure-requests';

/** A directive's sources, or `true` for value-less directives. */
export type CspDirectives = Partial<Record<CspDirectiveName, readonly string[] | true>>;

export type SecurityHeadersOptions = {
  /** Development mode: allows `'unsafe-eval'` (React refresh) and drops HSTS. */
  dev?: boolean;
  /** Extra sources appended to the default directives (e.g. an analytics origin). */
  extend?: CspDirectives;
  /** Directives that replace the defaults entirely. */
  override?: CspDirectives;
  /** Allow WebAssembly compilation (`'wasm-unsafe-eval'`). Default false. */
  wasm?: boolean;
  /** Allow `blob:` workers (Web Worker / OffscreenCanvas pipelines). Default false. */
  workers?: boolean;
  /**
   * Enable cross-origin isolation (COOP + COEP `require-corp`), required for
   * `SharedArrayBuffer` / WASM threads. Every cross-origin subresource must
   * then opt in via CORP/CORS. Default false.
   */
  crossOriginIsolated?: boolean;
  /** HSTS. `false` disables it; default 2 years with subdomains + preload. */
  hsts?: false | { maxAge?: number; includeSubDomains?: boolean; preload?: boolean };
  /** Report-only mode for rolling out a stricter policy. Default false. */
  reportOnly?: boolean;
};

export type HeaderPair = { key: string; value: string };

const DEFAULT_DIRECTIVES: CspDirectives = {
  'default-src': ["'self'"],
  // 'unsafe-inline' is required for Next.js' inline bootstrap without nonces.
  // blob: allows CSS Paint Worklets registered by @substrate-platform/ui.
  'script-src': ["'self'", "'unsafe-inline'", 'blob:'],
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:', 'https:'],
  'font-src': ["'self'", 'data:'],
  'connect-src': ["'self'", 'https:'],
  'frame-ancestors': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'object-src': ["'none'"],
  'upgrade-insecure-requests': true,
};

function mergeDirectives(options: SecurityHeadersOptions): CspDirectives {
  const merged: Record<string, string[] | true> = {};
  for (const [name, value] of Object.entries(DEFAULT_DIRECTIVES)) {
    merged[name] = value === true ? true : [...(value ?? [])];
  }

  const add = (name: CspDirectiveName, ...sources: string[]) => {
    const current = merged[name];
    merged[name] = current === true ? true : [...(current ?? []), ...sources];
  };

  if (options.dev) add('script-src', "'unsafe-eval'");
  if (options.wasm) add('script-src', "'wasm-unsafe-eval'");
  if (options.workers) add('worker-src', "'self'", 'blob:');
  // Plain-HTTP dev servers must not be upgraded to HTTPS.
  if (options.dev) delete merged['upgrade-insecure-requests'];

  for (const [name, value] of Object.entries(options.extend ?? {})) {
    if (value === true) merged[name] = true;
    else if (value) add(name as CspDirectiveName, ...value);
  }
  for (const [name, value] of Object.entries(options.override ?? {})) {
    if (value === undefined) continue;
    merged[name] = value === true ? true : [...value];
  }
  return merged as CspDirectives;
}

/** Serialise a CSP, de-duplicating sources while keeping their order. */
export function buildCsp(options: SecurityHeadersOptions = {}): string {
  return Object.entries(mergeDirectives(options))
    .map(([name, value]) => {
      if (value === true) return name;
      const sources = [...new Set(value as string[])];
      return sources.length ? `${name} ${sources.join(' ')}` : name;
    })
    .join('; ');
}

/** All hardening headers as `{ key, value }` pairs. */
export function createSecurityHeaders(options: SecurityHeadersOptions = {}): HeaderPair[] {
  const headers: HeaderPair[] = [
    {
      key: options.reportOnly ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy',
      value: buildCsp(options),
    },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), browsing-topics=(), interest-cohort=()',
    },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
    { key: 'Origin-Agent-Cluster', value: '?1' },
    { key: 'X-DNS-Prefetch-Control', value: 'on' },
  ];

  if (options.crossOriginIsolated) {
    headers.push({ key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' });
  }

  if (!options.dev && options.hsts !== false) {
    const { maxAge = 63_072_000, includeSubDomains = true, preload = true } = options.hsts ?? {};
    headers.push({
      key: 'Strict-Transport-Security',
      value: [`max-age=${maxAge}`, includeSubDomains && 'includeSubDomains', preload && 'preload']
        .filter(Boolean)
        .join('; '),
    });
  }

  return headers;
}

/** Next.js `headers()` adapter: applies the security headers to every route. */
export function nextHeaders(
  options: SecurityHeadersOptions = {},
): Promise<Array<{ source: string; headers: HeaderPair[] }>> {
  return Promise.resolve([{ source: '/(.*)', headers: createSecurityHeaders(options) }]);
}
