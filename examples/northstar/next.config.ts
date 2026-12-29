/**
 * Next.js 16 configuration for the Northstar example site.
 *
 * Northstar is a fully independent consumer of the Substrate platform.
 * It consumes @substrate-platform/site (the platform shell package) in addition to
 * the UI and content packages, proving that a third-party site can be
 * built entirely on platform primitives.
 *
 * - reactCompiler: opt-in to the React Compiler for automatic memoisation.
 * - cacheComponents: Partial Prerendering — static shells with streamed holes.
 * - experimental.viewTransition: enable the View Transitions API for routing.
 * - transpilePackages: consume the raw TypeScript source of the five
 *   workspace packages directly, with no separate build step required.
 */
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

const nextConfig: NextConfig = {
  reactCompiler: true,
  cacheComponents: true,
  experimental: {
    viewTransition: true,
    useTypeScriptCli: true,
  },
  transpilePackages: [
    '@substrate-platform/site',
    '@substrate-platform/ui',
    '@substrate-platform/content',
    '@substrate-platform/config',
    '@substrate-platform/contracts',
  ],
  // ── Security headers ────────────────────────────────────────────────
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
          },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // Next.js emits inline bootstrap scripts; without per-request nonces,
              // 'strict-dynamic' would block them and break hydration. blob: is needed
              // for CSS Paint Worklets registered by @substrate-platform/ui.
              `script-src 'self' 'unsafe-inline' blob:${isDev ? " 'unsafe-eval'" : ''}`,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https:",
              "font-src 'self' data:",
              "connect-src 'self' https:",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "object-src 'none'",
              'upgrade-insecure-requests',
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
