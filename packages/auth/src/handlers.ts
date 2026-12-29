/**
 * @substrate-platform/auth — Route Handler Factories & Rate Limiter.
 *
 * Implements:
 * - In-memory IP rate limiter for brute-force defense.
 * - Framework-agnostic `createLoginHandler` (password verification, timingSafeEqual, Set-Cookie).
 * - Framework-agnostic `createLogoutHandler` (session clearing, POST-only).
 */

import { timingSafeEqualStrings } from './crypto';
import { createSessionIssuer, deriveSessionKey } from './session';
import type {
  ExtractClientIpOptions,
  LoginHandlerOptions,
  LogoutHandlerOptions,
  RateLimiter,
  RateLimiterCheckResult,
} from './types';

/**
 * Options for `createInMemoryRateLimiter`.
 */
export interface InMemoryRateLimiterOptions {
  /** Maximum allowed consecutive failures before cooldown (default: 5). */
  readonly maxAttempts?: number;
  /** Cooldown window in seconds (default: 60). */
  readonly windowSeconds?: number;
  /**
   * Upper bound on tracked keys (default: 10_000). Expired entries are swept first; when the
   * map is still full the oldest entry is evicted, so memory stays bounded under key floods.
   */
  readonly maxKeys?: number;
}

/**
 * Creates an in-memory IP rate limiter.
 *
 * Suitable for single-instance deployments. For multi-instance or serverless deployments,
 * pass a shared implementation of `RateLimiter` (for example one backed by Redis or a
 * Durable Object) so limits are enforced across instances.
 */
export function createInMemoryRateLimiter(options: InMemoryRateLimiterOptions = {}): RateLimiter {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 5);
  const windowMs = Math.max(1, options.windowSeconds ?? 60) * 1000;
  const maxKeys = Math.max(1, options.maxKeys ?? 10_000);

  const storage = new Map<string, { count: number; resetAt: number }>();

  function sweep(now: number): void {
    for (const [key, entry] of storage) {
      if (entry.resetAt <= now) storage.delete(key);
    }
  }

  return {
    check(key: string): RateLimiterCheckResult {
      const now = Date.now();
      const entry = storage.get(key);

      if (!entry) {
        return { allowed: true };
      }

      if (entry.resetAt <= now) {
        storage.delete(key);
        return { allowed: true };
      }

      if (entry.count >= maxAttempts) {
        const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
        return { allowed: false, retryAfterSeconds };
      }

      return { allowed: true };
    },

    recordFailure(key: string): void {
      const now = Date.now();
      const entry = storage.get(key);

      if (entry && entry.resetAt > now) {
        entry.count += 1;
        return;
      }

      if (!entry && storage.size >= maxKeys) {
        sweep(now);
        if (storage.size >= maxKeys) {
          // Map preserves insertion order: the first key is the oldest.
          const oldest = storage.keys().next().value;
          if (oldest !== undefined) storage.delete(oldest);
        }
      }

      storage.set(key, { count: 1, resetAt: now + windowMs });
    },

    reset(key: string): void {
      storage.delete(key);
    },
  };
}

/** Fallback key used when no trustworthy client address is available. */
const UNKNOWN_CLIENT_IP = '127.0.0.1';

function firstHeaderValue(request: Request, name: string): string | null {
  const value = request.headers.get(name);
  if (!value) return null;
  const first = value.split(',')[0]?.trim();
  return first || null;
}

function isCloudflareWorkersRuntime(): boolean {
  return typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';
}

function isVercelRuntime(): boolean {
  return typeof process !== 'undefined' && Boolean(process.env?.VERCEL);
}

/**
 * Extracts the client IP used as the rate-limit key.
 *
 * Forwarding headers are client-controlled unless a trusted proxy overwrites them, so they are
 * only read when trust is established:
 *
 * 1. `options.proxyHeader` — always read when set (you are asserting your proxy sets it).
 * 2. `trustProxy: true` — reads `CF-Connecting-IP`, then `X-Real-IP`, then the first
 *    `X-Forwarded-For` entry.
 * 3. `trustProxy` unset — auto-detects the platform: on Cloudflare Workers only
 *    `CF-Connecting-IP` is read; on Vercel `X-Real-IP` / `X-Forwarded-For` are read
 *    (both are overwritten by the platform edge). Elsewhere no forwarding header is trusted.
 * 4. `trustProxy: false` — no forwarding header is read.
 *
 * Falls back to a shared loopback key when no trustworthy address exists.
 */
export function extractClientIp(request: Request, options: ExtractClientIpOptions = {}): string {
  if (options.proxyHeader) {
    const custom = firstHeaderValue(request, options.proxyHeader);
    if (custom) return custom;
  }

  if (options.trustProxy === false) {
    return UNKNOWN_CLIENT_IP;
  }

  if (options.trustProxy === true) {
    return (
      firstHeaderValue(request, 'cf-connecting-ip') ??
      firstHeaderValue(request, 'x-real-ip') ??
      firstHeaderValue(request, 'x-forwarded-for') ??
      UNKNOWN_CLIENT_IP
    );
  }

  if (isCloudflareWorkersRuntime()) {
    return firstHeaderValue(request, 'cf-connecting-ip') ?? UNKNOWN_CLIENT_IP;
  }

  if (isVercelRuntime()) {
    return (
      firstHeaderValue(request, 'x-real-ip') ??
      firstHeaderValue(request, 'x-forwarded-for') ??
      UNKNOWN_CLIENT_IP
    );
  }

  return UNKNOWN_CLIENT_IP;
}

function buildCookie(
  name: string,
  value: string,
  attrs: { path: string; maxAge: number; sameSite: 'Lax' | 'Strict' | 'None'; secure: boolean },
): string {
  const parts = [
    `${name}=${value}`,
    `Path=${attrs.path}`,
    `Max-Age=${attrs.maxAge}`,
    'HttpOnly',
    `SameSite=${attrs.sameSite}`,
  ];
  // Browsers reject SameSite=None cookies without Secure.
  if (attrs.secure || attrs.sameSite === 'None') parts.push('Secure');
  return parts.join('; ');
}

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const;

/**
 * Framework-agnostic route handler factory for admin login.
 *
 * Accepts POST requests containing `{ password: "..." }` or form data,
 * compares credentials in constant time against `secret`, and issues
 * a signed session cookie with strict security flags:
 * `HttpOnly; Secure; SameSite=Lax; Path=/`
 */
export function createLoginHandler(
  options: LoginHandlerOptions = {},
): (request: Request) => Promise<Response> {
  const secret = options.secret;
  const cookieName = options.cookieName ?? 'substrate_session';
  const maxAge = options.maxAgeSeconds ?? 60 * 60 * 24 * 7; // 7 days
  const rateLimiter = options.rateLimiter ?? createInMemoryRateLimiter();
  const signingSecret = options.sessionSecret ?? (secret ? deriveSessionKey(secret) : undefined);
  const sessionIssuer =
    options.sessionIssuer ??
    (signingSecret ? createSessionIssuer(signingSecret, { defaultTtlSeconds: maxAge }) : null);
  const path = options.path ?? '/';
  const sameSite = options.sameSite ?? 'Lax';
  const secureCookie =
    options.secureCookie ??
    (typeof process !== 'undefined' && process.env?.NODE_ENV === 'production');

  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') {
      return Response.json(
        { success: false, error: 'Method not allowed. Use POST for login.' },
        { status: 405, headers: { Allow: 'POST' } },
      );
    }

    const clientIp = extractClientIp(request, options);

    // ── Rate Limiting ──────────────────────────────────────────────
    const rateCheck = await rateLimiter.check(clientIp);
    if (!rateCheck.allowed) {
      const retryAfter = rateCheck.retryAfterSeconds ?? 60;
      return Response.json(
        { success: false, error: 'Too many failed login attempts. Please try again later.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(retryAfter),
          },
        },
      );
    }

    // ── Fail-closed when secret is unconfigured ────────────────────
    if (!secret || !sessionIssuer) {
      await rateLimiter.recordFailure(clientIp);
      return Response.json(
        { success: false, error: 'Authentication service unavailable.' },
        { status: 500 },
      );
    }

    // ── Body Extraction ────────────────────────────────────────────
    let candidatePassword = '';
    const contentType = request.headers.get('content-type') || '';

    try {
      if (contentType.includes('application/json')) {
        const body = (await request.json()) as { password?: unknown };
        candidatePassword = typeof body.password === 'string' ? body.password : '';
      } else if (
        contentType.includes('application/x-www-form-urlencoded') ||
        contentType.includes('multipart/form-data')
      ) {
        const formData = await request.formData();
        const pw = formData.get('password');
        candidatePassword = typeof pw === 'string' ? pw : '';
      }
    } catch {
      await rateLimiter.recordFailure(clientIp);
      return Response.json(
        { success: false, error: 'Invalid request body format.' },
        { status: 400 },
      );
    }

    // ── Constant-Time Verification ─────────────────────────────────
    const isMatch = timingSafeEqualStrings(candidatePassword, secret);
    if (!isMatch) {
      await rateLimiter.recordFailure(clientIp);
      return Response.json(
        { success: false, error: 'Invalid password credentials.' },
        { status: 401 },
      );
    }

    // Reset rate limiter on successful authentication
    await rateLimiter.reset?.(clientIp);

    // ── Issue Session & Set Cookie ─────────────────────────────────
    const sessionToken = await sessionIssuer.issue('admin', maxAge);

    const setCookieHeader = buildCookie(cookieName, encodeURIComponent(sessionToken), {
      path,
      maxAge,
      sameSite,
      secure: secureCookie,
    });

    return Response.json(
      { success: true, subject: 'admin' },
      {
        status: 200,
        headers: {
          ...NO_STORE_HEADERS,
          'Set-Cookie': setCookieHeader,
        },
      },
    );
  };
}

/**
 * Framework-agnostic route handler factory for admin logout.
 * Restricts to POST method, clears the session cookie and returns a JSON confirmation.
 */
export function createLogoutHandler(
  options: LogoutHandlerOptions = {},
): (request: Request) => Promise<Response> {
  const cookieName = options.cookieName ?? 'substrate_session';
  const path = options.path ?? '/';
  const sameSite = options.sameSite ?? 'Lax';
  const secureCookie =
    options.secureCookie ??
    (typeof process !== 'undefined' && process.env?.NODE_ENV === 'production');

  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') {
      return Response.json(
        { success: false, error: 'Method not allowed. Use POST for logout.' },
        { status: 405, headers: { Allow: 'POST' } },
      );
    }

    const setCookieHeader = buildCookie(cookieName, '', {
      path,
      maxAge: 0,
      sameSite,
      secure: secureCookie,
    });

    return Response.json(
      { success: true, message: 'Logged out successfully.' },
      {
        status: 200,
        headers: {
          ...NO_STORE_HEADERS,
          'Set-Cookie': setCookieHeader,
        },
      },
    );
  };
}
