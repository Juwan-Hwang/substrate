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
    '@substrate-platform/site',
    '@substrate-platform/ui',
    '@substrate-platform/content',
    '@substrate-platform/config',
    '@substrate-platform/contracts',
  ],
  // Security headers from one audited source (see @substrate-platform/site/security).
  headers: () => nextHeaders({ dev: isDev }),
};

export default nextConfig;
