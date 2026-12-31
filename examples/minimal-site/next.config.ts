/**
 * Next.js 16 configuration for the minimal-site example.
 *
 * - reactCompiler: opt-in to the React Compiler for automatic memoisation.
 * - cacheComponents: Partial Prerendering (formerly experimental.ppr) —
 *   static shells with streamed dynamic holes, opted-in per route.
 * - experimental.viewTransition: enable the View Transitions API for routing.
 * - transpilePackages: consume the raw TypeScript source of the three
 *   workspace packages directly, with no separate build step required.
 *
 * Note: lightningcss is consumed by @tailwindcss/postcss (see
 * postcss.config.mjs) rather than as a Turbopack loader rule, because
 * `lightningcss` is a CSS transformer library, not a webpack-style loader.
 */

import { fileURLToPath } from 'node:url';
import { nextHeaders } from '@substrate-platform/site/security';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

const nextConfig: NextConfig = {
  // Container builds (see the repo Dockerfile) set NEXT_OUTPUT=standalone:
  // Next traces exactly the files the server needs from the monorepo root,
  // so the runtime image carries no dev dependencies or other workspaces.
  ...(process.env.NEXT_OUTPUT === 'standalone' && {
    output: 'standalone' as const,
    outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  }),
  reactCompiler: true,
  cacheComponents: true,
  experimental: {
    viewTransition: true,
    useTypeScriptCli: true,
  },
  transpilePackages: [
    '@substrate-platform/ui',
    '@substrate-platform/content',
    '@substrate-platform/config',
    '@substrate-platform/site',
  ],
  // Security headers from one audited source (see @substrate-platform/site/security).
  headers: () => nextHeaders({ dev: isDev }),
};

export default nextConfig;
