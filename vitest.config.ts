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
      thresholds: {
        statements: 50,
        lines: 50,
        branches: 80,
        functions: 80,
      },
    },
  },
});
