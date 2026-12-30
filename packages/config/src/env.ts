/**
 * @substrate-platform/config/env — typed, feature-aware environment validation.
 *
 * `defineEnv()` validates `process.env` (or a Workers `env` binding) against
 * exactly the variables your enabled features need, checks their formats with
 * zod 4, and returns a frozen, fully-typed object. It fails fast at startup
 * with one message listing every problem instead of crashing later on the
 * first `undefined`.
 *
 * ```ts
 * // src/env.ts
 * import { defineEnv } from '@substrate-platform/config/env';
 * import { z } from 'zod';
 *
 * export const env = defineEnv(myFeatures, {
 *   extend: { NEXT_PUBLIC_SITE_URL: z.url() },
 * });
 * env.AUTH_SECRET;          // string (only when `auth` is enabled)
 * env.NEXT_PUBLIC_SITE_URL; // string
 * ```
 */
import { z } from 'zod';
import type { FeatureManifest } from './features';

type EnvSource = Record<string, string | undefined>;

/** A requirement satisfied by any one of `names` (aliases). */
type Requirement = {
  names: readonly [string, ...string[]];
  schema: z.ZodType<string>;
};

const url = z.url();
const nonEmpty = z.string().min(1);

/** Single source of truth: which variables each feature needs. */
export const FEATURE_ENV_REQUIREMENTS: {
  readonly [K in keyof FeatureManifest]?: readonly Requirement[];
} = {
  auth: [
    {
      names: ['AUTH_SECRET'],
      schema: z.string().min(32, 'must be at least 32 characters (use `openssl rand -base64 32`)'),
    },
    { names: ['DATABASE_URL'], schema: url },
  ],
  ai: [{ names: ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY'], schema: nonEmpty }],
  observability: [
    { names: ['OTEL_EXPORTER_OTLP_ENDPOINT'], schema: url },
    { names: ['SENTRY_DSN'], schema: url },
  ],
  edgeReadModel: [
    { names: ['TURSO_DATABASE_URL'], schema: nonEmpty },
    { names: ['TURSO_AUTH_TOKEN'], schema: nonEmpty },
  ],
  edge: [
    { names: ['CLOUDFLARE_API_TOKEN', 'CF_API_TOKEN'], schema: nonEmpty },
    { names: ['CLOUDFLARE_ACCOUNT_ID', 'CF_ACCOUNT_ID'], schema: nonEmpty },
  ],
  rateLimit: [
    { names: ['UPSTASH_REDIS_URL'], schema: url },
    { names: ['UPSTASH_REDIS_TOKEN'], schema: nonEmpty },
  ],
  turnstile: [
    { names: ['TURNSTILE_SECRET', 'TURNSTILE_SECRET_KEY'], schema: nonEmpty },
    { names: ['TURNSTILE_SITE_KEY', 'NEXT_PUBLIC_TURNSTILE_SITE_KEY'], schema: nonEmpty },
  ],
  storage: [{ names: ['R2_BUCKET_ID', 'CF_R2_BUCKET_ID'], schema: nonEmpty }],
  queue: [{ names: ['CF_QUEUE_NAME', 'QUEUE_NAME'], schema: nonEmpty }],
  realtime: [{ names: ['CF_DO_NAMESPACE', 'DURABLE_OBJECT_NAMESPACE'], schema: nonEmpty }],
};

export type EnvIssue = { variable: string; message: string };

function isOn(value: unknown): boolean {
  return value !== false && value !== 'off' && value !== undefined;
}

function label(names: readonly string[]): string {
  return names.length === 1 ? (names[0] as string) : names.join(' or ');
}

/** Every requirement problem for the enabled features (missing or malformed). */
export function checkFeatureEnv(
  manifest: Partial<FeatureManifest>,
  source: EnvSource = process.env,
): EnvIssue[] {
  const issues: EnvIssue[] = [];
  for (const [feature, requirements] of Object.entries(FEATURE_ENV_REQUIREMENTS)) {
    if (!isOn(manifest[feature as keyof FeatureManifest])) continue;
    for (const req of requirements ?? []) {
      const present = req.names.find((n) => source[n] !== undefined && source[n] !== '');
      if (!present) {
        issues.push({ variable: label(req.names), message: `required by feature "${feature}"` });
        continue;
      }
      const result = req.schema.safeParse(source[present]);
      if (!result.success) {
        issues.push({
          variable: present,
          message: result.error.issues[0]?.message ?? 'invalid value',
        });
      }
    }
  }
  return issues;
}

/** Values resolved for the enabled features, keyed by the canonical (first) name. */
type FeatureEnv = Readonly<Record<string, string>>;

export type DefineEnvOptions<TExtra extends z.ZodRawShape> = {
  /** App-specific variables, validated alongside the feature requirements. */
  extend?: TExtra;
  /** Where to read from. Default `process.env`; pass the Workers `env` binding at the edge. */
  source?: EnvSource;
  /** Skip validation (e.g. `next build` in CI without secrets). Default: `SKIP_ENV_VALIDATION`. */
  skip?: boolean;
};

export class EnvValidationError extends Error {
  readonly issues: EnvIssue[];
  constructor(issues: EnvIssue[]) {
    super(
      `Invalid environment:\n${issues.map((i) => `  • ${i.variable}: ${i.message}`).join('\n')}\n` +
        'See .env.example for every variable.',
    );
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

/**
 * Validate the environment for a feature manifest plus app-specific variables
 * and return a frozen, typed object. Throws {@link EnvValidationError} listing
 * every problem at once.
 */
export function defineEnv<TExtra extends z.ZodRawShape = Record<never, never>>(
  manifest: Partial<FeatureManifest>,
  options: DefineEnvOptions<TExtra> = {},
): FeatureEnv & z.infer<z.ZodObject<TExtra>> {
  const source = options.source ?? process.env;
  const skip =
    options.skip ?? (source.SKIP_ENV_VALIDATION === '1' || source.SKIP_ENV_VALIDATION === 'true');

  const issues = skip ? [] : checkFeatureEnv(manifest, source);

  const resolved: Record<string, string> = {};
  for (const [feature, requirements] of Object.entries(FEATURE_ENV_REQUIREMENTS)) {
    if (!isOn(manifest[feature as keyof FeatureManifest])) continue;
    for (const req of requirements ?? []) {
      const present = req.names.find((n) => source[n]);
      if (present) resolved[req.names[0]] = source[present] as string;
    }
  }

  let extra: Record<string, unknown> = {};
  if (options.extend) {
    const parsed = z.object(options.extend).safeParse(source);
    if (parsed.success) {
      extra = parsed.data;
    } else if (!skip) {
      for (const issue of parsed.error.issues) {
        issues.push({ variable: String(issue.path[0] ?? '?'), message: issue.message });
      }
    }
  }

  if (issues.length > 0) throw new EnvValidationError(issues);
  return Object.freeze({ ...resolved, ...extra }) as FeatureEnv & z.infer<z.ZodObject<TExtra>>;
}
