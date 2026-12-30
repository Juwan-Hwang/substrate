/**
 * Optional vendor integrations. `@sentry/nextjs` and `posthog-node` are
 * optional peer dependencies, loaded lazily only when these are called.
 */

export type SentryConfig = {
  dsn: string;
  environment: string;
  release?: string;
  /** Trace sample rate, 0–1. Default 0.1. */
  tracesSampleRate?: number;
};

export async function initSentry(config: SentryConfig): Promise<void> {
  const Sentry = await import('@sentry/nextjs');
  Sentry.init({
    dsn: config.dsn,
    environment: config.environment,
    ...(config.release !== undefined ? { release: config.release } : {}),
    tracesSampleRate: config.tracesSampleRate ?? 0.1,
  });
}

export type PostHogConfig = {
  apiKey: string;
  host?: string;
};

export async function createPostHog(config: PostHogConfig) {
  const { PostHog } = await import('posthog-node');
  return new PostHog(config.apiKey, { host: config.host ?? 'https://us.i.posthog.com' });
}
