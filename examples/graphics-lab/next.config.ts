import { fileURLToPath } from 'node:url';
import { nextHeaders } from '@substrate-platform/site/security';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

/** Next.js config for graphics-lab example. */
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
    '@substrate-platform/graphics',
    '@substrate-platform/config',
    '@substrate-platform/site',
    '@substrate-platform/ui',
  ],
  // Security headers from one audited source (see @substrate-platform/site/security).
  headers: () => nextHeaders({ dev: isDev, wasm: true, workers: true }),
};

export default nextConfig;
