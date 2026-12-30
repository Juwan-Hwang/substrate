import { nextHeaders } from '@substrate-platform/site/security';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

/** Next.js config for realtime-room example. */
const nextConfig: NextConfig = {
  reactCompiler: true,
  cacheComponents: true,
  experimental: {
    useTypeScriptCli: true,
  },
  transpilePackages: [
    '@substrate-platform/config',
    '@substrate-platform/site',
    '@substrate-platform/ui',
  ],
  // Security headers from one audited source (see @substrate-platform/site/security).
  headers: () => nextHeaders({ dev: isDev, extend: { 'connect-src': ['wss:'] } }),
};

export default nextConfig;
