/**
 * Cloudflare Turnstile — bot protection for form submissions.
 *
 * Verifies Turnstile tokens server-side via the Siteverify API.
 * Used to protect experiment submissions, newsletter signups, and
 * content reindex triggers.
 *
 * Security policy: fail-closed. If no secret is configured, verification
 * always fails in production. In development (NODE_ENV !== 'production'),
 * verification is skipped with a warning.
 */

import { createEdgeLogger } from './logger';

const logger = createEdgeLogger('turnstile');

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** Turnstile tokens are at most 2048 characters. */
const MAX_TOKEN_LENGTH = 2048;
const DEFAULT_TIMEOUT_MS = 5000;

export type TurnstileConfig = {
  secretKey: string;
  siteKey?: string;
  /** When set, the verified token must have been issued for this hostname. */
  expectedHostname?: string;
  /** When set, the verified token must carry this widget action. */
  expectedAction?: string;
  /** Siteverify request timeout in milliseconds (default 5000). Fails closed on timeout. */
  timeoutMs?: number;
};

export type TurnstileResult = {
  success: boolean;
  errorCodes?: string[] | undefined;
  challengeTs?: string | undefined;
  hostname?: string | undefined;
  action?: string | undefined;
  cdata?: string | undefined;
};

function isProduction(): boolean {
  // `process` is not defined in every Workers configuration; treat its absence as production.
  if (typeof process === 'undefined' || !process.env) return true;
  return process.env.NODE_ENV === 'production';
}

/**
 * Verify a Turnstile token.
 *
 * Call this in a Hono middleware or route handler:
 * ```ts
 * const result = await verifyTurnstile(token, req.ip, { secretKey: env.TURNSTILE_SECRET });
 * if (!result.success) return c.json({ error: 'Bot verification failed' }, 403);
 * ```
 *
 * Fail-closed: a missing secret in production, an empty or oversized token, a network
 * error, a timeout, a non-2xx response, or a hostname/action mismatch all return
 * `{ success: false }`. In development with no secret, returns `{ success: true }`
 * with a warning.
 */
export async function verifyTurnstile(
  token: string,
  remoteip?: string,
  config?: TurnstileConfig,
): Promise<TurnstileResult> {
  if (!config?.secretKey) {
    if (isProduction()) {
      logger.error('No secret key configured in production — rejecting request');
      return { success: false, errorCodes: ['missing-secret'] };
    }
    logger.warn('No secret key configured — skipping verification (development only)');
    return { success: true };
  }

  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return { success: false, errorCodes: ['invalid-input-response'] };
  }

  const body = new URLSearchParams({
    secret: config.secretKey,
    response: token,
    idempotency_key: crypto.randomUUID(),
  });

  if (remoteip) {
    body.set('remoteip', remoteip);
  }

  let data: {
    success: boolean;
    'error-codes'?: string[];
    challenge_ts?: string;
    hostname?: string;
    action?: string;
    cdata?: string;
  };

  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(config.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    if (!res.ok) {
      logger.error('Siteverify returned a non-OK status', { status: res.status });
      return { success: false, errorCodes: ['siteverify-unavailable'] };
    }
    data = (await res.json()) as typeof data;
  } catch (error) {
    logger.error('Siteverify request failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    return { success: false, errorCodes: ['siteverify-unavailable'] };
  }

  const result: TurnstileResult = {
    success: data.success === true,
    errorCodes: data['error-codes'],
    challengeTs: data.challenge_ts,
    hostname: data.hostname,
    action: data.action,
    cdata: data.cdata,
  };

  if (result.success && config.expectedHostname && data.hostname !== config.expectedHostname) {
    return { ...result, success: false, errorCodes: ['hostname-mismatch'] };
  }
  if (result.success && config.expectedAction && data.action !== config.expectedAction) {
    return { ...result, success: false, errorCodes: ['action-mismatch'] };
  }

  return result;
}

/**
 * Hono middleware for Turnstile verification.
 *
 * Reads the token from the `cf-turnstile-response` header and forwards the
 * `CF-Connecting-IP` address (set by Cloudflare) to Siteverify.
 */
export function turnstileMiddleware(config: TurnstileConfig) {
  return async (
    c: { req: { header(name: string): string | undefined } },
    next: () => Promise<void>,
  ) => {
    const token = c.req.header('cf-turnstile-response');
    if (!token) {
      return new Response(JSON.stringify({ error: 'Missing Turnstile token' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const result = await verifyTurnstile(token, c.req.header('cf-connecting-ip'), config);
    if (!result.success) {
      return new Response(
        JSON.stringify({ error: 'Bot verification failed', codes: result.errorCodes }),
        {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }

    await next();
  };
}
