import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class ExitSignal extends Error {}

let dir: string;
let exitCodes: number[];
let logs: string[];
let errors: string[];
/** Set once the CLI's top-level `.catch` has logged an Error object. */
let inTopLevelHandler = false;
const scaffoldSite = vi.fn();
const prompts = {
  ask: vi.fn(async (_q: string, d?: string) => d ?? ''),
  askPreset: vi.fn(async () => 'graphics'),
  askContentModel: vi.fn(async () => 'article'),
  askChannel: vi.fn(async () => 'latest'),
  closePrompts: vi.fn(),
};

interface RunOptions {
  /** Pretend the CLI is installed from npm (no monorepo above it). */
  standaloneInstall?: boolean;
  missingTemplate?: boolean;
  until?: () => boolean;
}

async function run(args: string[], options: RunOptions = {}): Promise<void> {
  vi.resetModules();
  vi.doMock('node:process', async () => {
    const actual = await vi.importActual<typeof import('node:process')>('node:process');
    return {
      ...actual,
      argv: ['bun', 'cli.ts', ...args],
      cwd: () => dir,
      exit: (code?: number) => {
        exitCodes.push(code ?? 0);
        // A real exit never returns, so abort the flow — except inside the
        // top-level `.catch`, where throwing would become an unhandled rejection.
        if (!inTopLevelHandler) throw new ExitSignal(`exit ${code}`);
      },
    };
  });
  vi.doMock('../scaffold', () => ({ scaffoldSite }));
  vi.doMock('../prompts', () => prompts);
  vi.doMock('../fs', async () => {
    const actual = await vi.importActual<typeof import('../fs')>('../fs');
    return {
      ...actual,
      findMonorepoRoot: options.standaloneInstall ? () => null : actual.findMonorepoRoot,
      resolveTemplateDir: options.missingTemplate
        ? () => join(dir, 'no-such-template')
        : actual.resolveTemplateDir,
    };
  });
  await import('../cli');
  const until = options.until ?? (() => exitCodes.length > 0 || scaffoldSite.mock.calls.length > 0);
  await vi.waitFor(() => {
    if (!until()) throw new Error('cli still running');
  });
  // Let the top-level `.catch` (a microtask chain) settle before the next test.
  await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'substrate-cli-'));
  exitCodes = [];
  logs = [];
  errors = [];
  inTopLevelHandler = false;
  scaffoldSite.mockReset();
  for (const fn of Object.values(prompts)) fn.mockClear();
  vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
    logs.push(a.join(' '));
  });
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
    if (a[0] instanceof Error) inTopLevelHandler = true;
    errors.push(a.map(String).join(' '));
  });
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.doUnmock('node:process');
  vi.doUnmock('../scaffold');
  vi.doUnmock('../prompts');
  vi.doUnmock('../fs');
});

describe('create-substrate-site CLI: argument parsing', () => {
  it('prints help and exits 0', async () => {
    await run(['--help']);
    expect(exitCodes[0]).toBe(0);
    expect(logs.join('\n')).toContain('Usage:');
    expect(logs.join('\n')).toContain('ai-archive');
    expect(scaffoldSite).not.toHaveBeenCalled();
  });

  it.each([
    [['site', '--preset', 'bogus'], /unknown preset "bogus"/],
    [['site', '--content-model', 'bogus'], /unknown content model "bogus"/],
    [['site', '--channel', 'beta'], /unknown channel "beta"/],
    [['site', '--author'], /missing value for "--author"/],
  ])('rejects %j', async (args, message) => {
    await run(args);
    expect(exitCodes[0]).toBe(1);
    expect(errors.join('\n')).toMatch(message);
    expect(scaffoldSite).not.toHaveBeenCalled();
  });

  it('scaffolds non-interactively into examples/ inside the monorepo', async () => {
    await run(['My Site', '--preset', 'realtime', '--author', 'Bob', '--unknown-flag']);
    expect(exitCodes).toEqual([]);
    expect(prompts.ask).not.toHaveBeenCalled();
    const opts = scaffoldSite.mock.calls[0]?.[0];
    expect(opts).toMatchObject({
      name: 'my-site',
      preset: 'realtime',
      contentModel: 'generic',
      author: 'Bob',
      siteUrl: 'https://my-site.com',
      channel: 'canary',
      standalone: false,
      targetDir: join(dir, 'examples', 'my-site'),
    });
    expect(opts.templateDir).toMatch(/examples[\\/]northstar$/);
    expect(opts.version).toBeUndefined();
  });

  it('honours --standalone, --url, --content-model, --channel and --version', async () => {
    await run([
      'solo',
      '--preset',
      'minimal',
      '--standalone',
      '--url',
      'https://solo.dev',
      '--content-model',
      'article',
      '--channel',
      'latest',
      '--version',
      '1.2.3',
    ]);
    expect(scaffoldSite.mock.calls[0]?.[0]).toMatchObject({
      name: 'solo',
      contentModel: 'article',
      author: 'Anonymous',
      siteUrl: 'https://solo.dev',
      channel: 'latest',
      version: '1.2.3',
      standalone: true,
      targetDir: join(dir, 'solo'),
    });
  });

  it('fails clearly when the template directory is missing', async () => {
    await run(['x', '--preset', 'minimal'], { missingTemplate: true });
    expect(exitCodes[0]).toBe(1);
    expect(errors.join('\n')).toContain('template directory not found');
    expect(errors.join('\n')).toContain('Expected to find examples/northstar/');
  });

  it('explains the bundled template when installed standalone', async () => {
    await run(['x', '--preset', 'minimal'], { missingTemplate: true, standaloneInstall: true });
    expect(errors.join('\n')).toContain('should be bundled');
  });

  it('reports scaffold failures through the top-level handler', async () => {
    scaffoldSite.mockImplementation(() => {
      throw new Error('boom');
    });
    await run(['x', '--preset', 'minimal']);
    expect(exitCodes).toEqual([1]);
    expect(errors.join('\n')).toContain('boom');
  });
});

describe('create-substrate-site CLI: interactive mode', () => {
  it('prompts for missing answers and skips the channel prompt in monorepo mode', async () => {
    await run(['picked-name']);
    expect(prompts.ask).toHaveBeenCalledWith('Site name (kebab-case)', 'picked-name');
    expect(prompts.askPreset).toHaveBeenCalledWith(undefined);
    expect(prompts.askChannel).not.toHaveBeenCalled();
    expect(prompts.closePrompts).toHaveBeenCalled();
    expect(scaffoldSite.mock.calls[0]?.[0]).toMatchObject({
      name: 'picked-name',
      preset: 'graphics',
      contentModel: 'article',
      author: 'Anonymous',
      siteUrl: 'https://picked-name.com',
      channel: 'canary',
    });
  });

  it('asks for the channel when standalone and fills empty answers with defaults', async () => {
    prompts.ask.mockImplementation(async () => '');
    await run([], { standaloneInstall: true });
    expect(prompts.askChannel).toHaveBeenCalled();
    expect(scaffoldSite.mock.calls[0]?.[0]).toMatchObject({
      name: 'my-site',
      author: 'Anonymous',
      siteUrl: 'https://.com',
      channel: 'latest',
      standalone: true,
    });
    prompts.ask.mockImplementation(async (_q: string, d?: string) => d ?? '');
  });

  it('keeps a pinned version and skips the channel prompt', async () => {
    await run(['--version', '0.4.0'], { standaloneInstall: true });
    expect(prompts.askChannel).not.toHaveBeenCalled();
    expect(scaffoldSite.mock.calls[0]?.[0]).toMatchObject({ version: '0.4.0', channel: 'canary' });
  });

  it('closes prompts even when a prompt fails', async () => {
    prompts.askPreset.mockRejectedValueOnce(new Error('stdin closed'));
    await run(['a']);
    expect(prompts.closePrompts).toHaveBeenCalled();
    expect(exitCodes).toEqual([1]);
  });
});

describe('create-substrate-site CLI: add subcommand', () => {
  beforeEach(() => {
    mkdirSync(join(dir, 'site', 'src', 'app'), { recursive: true });
    writeFileSync(
      join(dir, 'site', 'package.json'),
      JSON.stringify({ name: 'site', dependencies: { '@substrate-platform/site': '^0.3.0' } }),
    );
  });

  it('prints add help and exits 1 without a feature', async () => {
    await run(['add']);
    expect(exitCodes[0]).toBe(1);
    expect(logs.join('\n')).toContain('substrate add');
  });

  it('prints add help and exits 0 with --help', async () => {
    await run(['add', 'health', '--help']);
    expect(exitCodes[0]).toBe(0);
  });

  it('adds a feature in --cwd and lists written files and deps', async () => {
    await run(['add', 'health', '--cwd', 'site'], {
      until: () => logs.some((l) => l.includes('bun install')),
    });
    expect(exitCodes).toEqual([]);
    const out = logs.join('\n');
    expect(out).toContain('src/app/api/health/route.ts');
    expect(out).toContain('dependency @substrate-platform/observability@^0.3.0');
    const pkg = JSON.parse(readFileSync(join(dir, 'site', 'package.json'), 'utf-8'));
    expect(pkg.dependencies['@substrate-platform/observability']).toBe('^0.3.0');
  });

  it('reports dry runs and skipped files', async () => {
    mkdirSync(join(dir, 'site', 'src', 'app', 'api', 'health'), { recursive: true });
    writeFileSync(join(dir, 'site', 'src', 'app', 'api', 'health', 'route.ts'), 'custom');
    await run(['add', 'health', '--cwd', 'site', '--dry-run'], {
      until: () => logs.some((l) => l.includes('exists, use --force')),
    });
    expect(logs.join('\n')).toContain('(dry run)');
  });

  it('exits 1 with the error message for unknown features', async () => {
    await run(['add', 'nope', '--cwd', 'site']);
    expect(exitCodes[0]).toBe(1);
    expect(errors.join('\n')).toMatch(/Unknown feature/);
  });
});
