import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { checkFeatureEnv, defineEnv, EnvValidationError } from '../env';

const secret = 'a'.repeat(32);

describe('checkFeatureEnv', () => {
  it('only checks variables for enabled features', () => {
    expect(checkFeatureEnv({ auth: false, ai: false }, {})).toEqual([]);
  });

  it('reports missing and malformed values', () => {
    const issues = checkFeatureEnv({ auth: true }, { AUTH_SECRET: 'short', DATABASE_URL: 'nope' });
    expect(issues.map((i) => i.variable)).toEqual(['AUTH_SECRET', 'DATABASE_URL']);
    expect(issues[0]?.message).toMatch(/32 characters/);
  });

  it('accepts any alias of a requirement', () => {
    expect(checkFeatureEnv({ ai: true }, { ANTHROPIC_API_KEY: 'k' })).toEqual([]);
  });
});

describe('defineEnv', () => {
  it('returns a frozen object keyed by canonical names, plus extensions', () => {
    const env = defineEnv(
      { auth: true, edge: true },
      {
        source: {
          AUTH_SECRET: secret,
          DATABASE_URL: 'postgres://db.local/app',
          CF_API_TOKEN: 't',
          CLOUDFLARE_ACCOUNT_ID: 'acc',
          SITE_URL: 'https://example.com',
        },
        extend: { SITE_URL: z.url() },
      },
    );
    expect(env.AUTH_SECRET).toBe(secret);
    expect(env.CLOUDFLARE_API_TOKEN).toBe('t');
    expect(env.SITE_URL).toBe('https://example.com');
    expect(Object.isFrozen(env)).toBe(true);
  });

  it('throws one error listing every problem', () => {
    try {
      defineEnv({ auth: true }, { source: {}, extend: { SITE_URL: z.url() } });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      const vars = (error as EnvValidationError).issues.map((i) => i.variable);
      expect(vars).toEqual(['AUTH_SECRET', 'DATABASE_URL', 'SITE_URL']);
    }
  });

  it('can be skipped for secret-less builds', () => {
    expect(() => defineEnv({ auth: true }, { source: { SKIP_ENV_VALIDATION: '1' } })).not.toThrow();
  });
});
