import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.{test,spec}.{ts,tsx}'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/e2e/**',
      // Scaffold templates are copied into new projects and tested there.
      'packages/create-substrate-site/templates/**',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary', 'lcov', 'html'],
      include: ['packages/*/src/**/*.{ts,tsx}'],
      exclude: ['**/*.config.{ts,js}', '**/*.d.ts', '**/__tests__/**', '**/*.stories.tsx'],
      // Ratchet: CI fails if coverage drops below these floors. Raise them as
      // coverage grows — never lower them.
      // Ratchet: Vitest 5's AST-aware v8 remapping counts branches/functions
      // far more precisely than v3 did, so the baseline was re-measured.
      // Raise these whenever coverage goes up — never lower them.
      thresholds: {
        statements: 55,
        lines: 55,
        branches: 55,
        functions: 56,
      },
    },
  },
});
