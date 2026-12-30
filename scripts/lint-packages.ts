// lint-packages.ts — validate every publishable package the way consumers see it.
//
// For each non-private workspace package with a build output:
//   1. publint --strict     → package.json / exports / files correctness
//   2. attw (esm-only)      → type declarations resolve for node16 + bundler
//
// CSS entry points are excluded from attw (they have no types by design).
// Requires packages to be built first (`bun run build --filter "@substrate-platform/*"`).
//
// Usage: bun run scripts/lint-packages.ts
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

type Pkg = { name?: string; private?: boolean; exports?: Record<string, unknown> };

const root = new URL('..', import.meta.url).pathname;
const dirs = readdirSync(join(root, 'packages')).map((d) => join(root, 'packages', d));

let failed = 0;
for (const dir of dirs) {
  const pkgPath = join(dir, 'package.json');
  if (!existsSync(pkgPath)) continue;
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as Pkg;
  if (pkg.private || !pkg.name) continue;

  console.log(`\n▶ ${pkg.name}`);
  const run = (cmd: string, args: string[]) => {
    const res = spawnSync(cmd, args, { cwd: dir, stdio: 'inherit' });
    if (res.status !== 0) failed++;
  };

  run('bunx', ['publint@0.3', '--strict']);

  const hasTypedExports = pkg.exports && Object.keys(pkg.exports).some((k) => !k.endsWith('.css'));
  if (hasTypedExports) {
    const cssEntries = Object.keys(pkg.exports ?? {}).filter((k) => k.endsWith('.css'));
    run('bunx', [
      '@arethetypeswrong/cli@0.18',
      '--pack',
      '.',
      '--profile',
      'esm-only',
      ...(cssEntries.length ? ['--exclude-entrypoints', ...cssEntries] : []),
    ]);
  }
}

if (failed > 0) {
  console.error(`\n✖ ${failed} package check(s) failed`);
  process.exit(1);
}
console.log('\n✔ All packages pass publint and attw');
