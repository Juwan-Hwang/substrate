/**
 * Next.js 16 configuration for the Substrate documentation site.
 *
 * The docs app is a consumer of the platform like any other site: its
 * security headers come from `@substrate-platform/site/security`, the one
 * audited source of truth for the CSP and hardening headers.
 *
 * - createMDX(): fumadocs-mdx compiles `content/docs/**` via the macro API
 *   declared in `src/lib/source.ts`.
 * - reactCompiler: automatic memoisation (React Compiler).
 * - transpilePackages: consume the raw TypeScript source of the workspace
 *   `@substrate-platform/site` package (resolved via tsconfig paths).
 */
import { nextHeaders } from '@substrate-platform/site/security';
import { createMDX } from 'fumadocs-mdx/next';
import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

const nextConfig: NextConfig = {
  reactCompiler: true,
  reactStrictMode: true,
  // The repo compiles with TypeScript 7 (native); Next must shell out to its CLI.
  experimental: { useTypeScriptCli: true },
  transpilePackages: ['@substrate-platform/site'],
  // Security headers from one audited source (see @substrate-platform/site/security).
  headers: () => nextHeaders({ dev: isDev }),
};

const withMDX = createMDX({ macro: { include: ['src/lib/source.ts'] } });

export default withMDX(nextConfig);
