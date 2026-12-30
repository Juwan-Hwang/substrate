/**
 * Next.js configuration for the AI Archive example.
 *
 * - `reactCompiler`: compile-time memoisation for React 19.
 * - `cacheComponents`: Partial Prerendering — static shell with streaming holes.
 * - `transpilePackages`: the workspace packages ship as TypeScript source,
 *   so Next must transpile them before bundling.
 */
import { nextHeaders } from '@substrate-platform/site/security';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

const nextConfig: NextConfig = {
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
