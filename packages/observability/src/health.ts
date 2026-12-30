/**
 * Health-check handler following the IETF "Health Check Response Format for
 * HTTP APIs" draft (`application/health+json`). Framework-agnostic: returns a
 * `(request: Request) => Promise<Response>` usable as a Next.js route handler,
 * a Bun.serve fetch handler, or a Worker.
 *
 * ```ts
 * // app/api/health/route.ts
 * export const GET = createHealthHandler({
 *   version: '1.4.0',
 *   checks: { database: () => db.execute('select 1') },
 * });
 * ```
 *
 * `?probe=live` skips dependency checks (liveness); the default runs them
 * (readiness). Each check gets a timeout; a failing `critical` check makes the
 * endpoint return 503, a failing non-critical one degrades to `warn` (200).
 */

export type HealthStatus = 'pass' | 'warn' | 'fail';

export type HealthCheck =
  | (() => unknown | Promise<unknown>)
  | {
      run: () => unknown | Promise<unknown>;
      /** A failure makes the whole service `fail` (503). Default true. */
      critical?: boolean;
      /** Per-check timeout in ms. Default: handler timeout. */
      timeoutMs?: number;
    };

export type HealthOptions = {
  checks?: Record<string, HealthCheck>;
  version?: string;
  serviceId?: string;
  /** Default timeout per check in ms. Default 2000. */
  timeoutMs?: number;
};

export type HealthCheckResult = {
  status: HealthStatus;
  observedValue?: number;
  observedUnit?: 'ms';
  time: string;
  output?: string;
};

export type HealthResponse = {
  status: HealthStatus;
  version?: string;
  serviceId?: string;
  checks?: Record<string, HealthCheckResult[]>;
};

class HealthTimeoutError extends Error {}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new HealthTimeoutError(`timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Run checks and compute the aggregate health (exposed for tests and custom transports). */
export async function runHealthChecks(
  options: HealthOptions = {},
  live = false,
): Promise<HealthResponse> {
  const defaultTimeout = options.timeoutMs ?? 2000;
  const entries = live ? [] : Object.entries(options.checks ?? {});

  const results = await Promise.all(
    entries.map(async ([name, check]) => {
      const spec = typeof check === 'function' ? { run: check } : check;
      const critical = spec.critical ?? true;
      const started = performance.now();
      try {
        await withTimeout(Promise.resolve().then(spec.run), spec.timeoutMs ?? defaultTimeout);
        const result: HealthCheckResult = {
          status: 'pass',
          observedValue: Math.round(performance.now() - started),
          observedUnit: 'ms',
          time: new Date().toISOString(),
        };
        return { name, critical, result };
      } catch (error) {
        const result: HealthCheckResult = {
          status: critical ? 'fail' : 'warn',
          observedValue: Math.round(performance.now() - started),
          observedUnit: 'ms',
          time: new Date().toISOString(),
          // Never leak stack traces or connection strings.
          output: error instanceof HealthTimeoutError ? error.message : 'check failed',
        };
        return { name, critical, result };
      }
    }),
  );

  const status: HealthStatus = results.some((r) => r.result.status === 'fail')
    ? 'fail'
    : results.some((r) => r.result.status === 'warn')
      ? 'warn'
      : 'pass';

  return {
    status,
    ...(options.version ? { version: options.version } : {}),
    ...(options.serviceId ? { serviceId: options.serviceId } : {}),
    ...(results.length
      ? { checks: Object.fromEntries(results.map((r) => [r.name, [r.result]])) }
      : {}),
  };
}

export function createHealthHandler(options: HealthOptions = {}) {
  return async (request: Request): Promise<Response> => {
    const live = new URL(request.url).searchParams.get('probe') === 'live';
    const body = await runHealthChecks(options, live);
    return new Response(request.method === 'HEAD' ? null : JSON.stringify(body), {
      status: body.status === 'fail' ? 503 : 200,
      headers: {
        'content-type': 'application/health+json',
        'cache-control': 'no-store',
      },
    });
  };
}
