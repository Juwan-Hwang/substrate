/**
 * Next.js configuration for the AI Archive example.
 *
 * - `reactCompiler`: compile-time memoisation for React 19.
 * - `cacheComponents`: Partial Prerendering — static shell with streaming holes.
 * - `transpilePackages`: the workspace packages ship as TypeScript source,
 *   so Next must transpile them before bundling.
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
    useTypeScriptCli: true,
  },
  transpilePackages: [
    '@substrate-platform/db',
    '@substrate-platform/ai',
    '@substrate-platform/config',
    '@substrate-platform/content',
    '@substrate-platform/site',
  ],
  // Security headers from one audited source (see @substrate-platform/site/security).
  headers: () => nextHeaders({ dev: isDev }),
};

export default nextConfig;
