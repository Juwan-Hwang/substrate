#!/usr/bin/env bun
/**
 * check-size.ts — Bun-native bundle-size budgets (no size-limit / webpack).
 *
 * For every entry in size-budgets.json, bundles the built ESM entry with
 * Bun.build (minified, tree-shaken, dependencies external — what a consumer
 * actually pays for this package's own code) and checks the brotli size
 * against its budget. Raw files (e.g. the WASM binary) are measured as-is.
 *
 *   bun run size            # check
 *   bun run size --json     # machine-readable
 *   bun run size --group wasm  # only one group
 *
 * Writes a Markdown table to $GITHUB_STEP_SUMMARY when present.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

type Budget = {
  /** Display name. */
  name: string;
  /** Built file to measure, relative to repo root. */
  path: string;
  /** Max brotli size, e.g. "12 kB". */
  limit: string;
  /** Bundle the file (default true for .js; false measures the raw file). */
  bundle?: boolean;
  /** Group selected with `--group` (e.g. js, wasm). */
  group?: string;
};

const ROOT = resolve(import.meta.dir, '..');
const groupArg = process.argv.indexOf('--group');
const group = groupArg > -1 ? process.argv[groupArg + 1] : undefined;
const budgets: Budget[] = (
  JSON.parse(readFileSync(join(ROOT, 'size-budgets.json'), 'utf-8')) as Budget[]
).filter((b) => !group || (b.group ?? 'js') === group);
const asJson = process.argv.includes('--json');

function parseLimit(limit: string): number {
  const m = limit.trim().match(/^([\d.]+)\s*(b|kb|kib|mb|mib)?$/i);
  if (!m) throw new Error(`Invalid limit "${limit}"`);
  const n = Number(m[1]);
  const unit = (m[2] ?? 'b').toLowerCase();
  return Math.round(
    n * ({ b: 1, kb: 1000, kib: 1024, mb: 1e6, mib: 1048576 } as Record<string, number>)[unit]!,
  );
}

function fmt(bytes: number): string {
  return bytes < 1000 ? `${bytes} B` : `${(bytes / 1000).toFixed(2)} kB`;
}

function packageDeps(file: string): string[] {
  // Walk up to the nearest package.json; every declared dependency stays external.
  let dir = dirname(file);
  while (dir !== ROOT && dir !== '/') {
    const pkgPath = join(dir, 'package.json');
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      return Object.keys({
        ...pkg.dependencies,
        ...pkg.peerDependencies,
        ...pkg.optionalDependencies,
      });
    }
    dir = dirname(dir);
  }
  return [];
}

async function measure(budget: Budget): Promise<{ raw: number; gzip: number; brotli: number }> {
  const file = join(ROOT, budget.path);
  if (!existsSync(file)) throw new Error(`${budget.path} not found — run the build first`);

  let bytes: Uint8Array;
  const shouldBundle = budget.bundle ?? file.endsWith('.js');
  if (shouldBundle) {
    const deps = packageDeps(file);
    const result = await Bun.build({
      entrypoints: [file],
      minify: true,
      target: 'browser',
      format: 'esm',
      external: [...deps, ...deps.map((d) => `${d}/*`), 'node:*'],
    });
    if (!result.success) throw new Error(result.logs.map(String).join('\n'));
    const out = result.outputs.find((o) => o.kind === 'entry-point');
    bytes = new Uint8Array(await out!.arrayBuffer());
  } else {
    bytes = readFileSync(file);
  }

  return {
    raw: bytes.byteLength,
    gzip: gzipSync(bytes, { level: 9 }).byteLength,
    brotli: brotliCompressSync(bytes, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
    }).byteLength,
  };
}

const rows: Array<
  Budget & { raw: number; gzip: number; brotli: number; max: number; ok: boolean }
> = [];
let failed = false;
for (const budget of budgets) {
  try {
    const size = await measure(budget);
    const max = parseLimit(budget.limit);
    const ok = size.brotli <= max;
    if (!ok) failed = true;
    rows.push({ ...budget, ...size, max, ok });
  } catch (error) {
    failed = true;
    console.error(`✖ ${budget.name}: ${(error as Error).message}`);
  }
}

if (asJson) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  for (const r of rows) {
    const pct = Math.round((r.brotli / r.max) * 100);
    console.log(
      `${r.ok ? '✔' : '✖'} ${r.name.padEnd(34)} ${fmt(r.brotli).padStart(10)} br  / ${r.limit.padEnd(8)} (${pct}%)  ${fmt(r.gzip)} gz, ${fmt(r.raw)} min`,
    );
  }
}

const summary = process.env.GITHUB_STEP_SUMMARY;
if (summary) {
  const lines = [
    `### Bundle size budgets${group ? ` (${group})` : ''}`,
    '',
    '| Entry | Brotli | Gzip | Minified | Budget | |',
    '|---|---:|---:|---:|---:|---|',
    ...rows.map(
      (r) =>
        `| ${r.name} | ${fmt(r.brotli)} | ${fmt(r.gzip)} | ${fmt(r.raw)} | ${r.limit} | ${r.ok ? '✅' : '❌'} |`,
    ),
    '',
  ];
  appendFileSync(summary, `${lines.join('\n')}\n`);
}

if (failed) {
  console.error(
    '\nSize budget exceeded (or entry missing). Shrink the code or raise the budget deliberately.',
  );
  process.exit(1);
}
