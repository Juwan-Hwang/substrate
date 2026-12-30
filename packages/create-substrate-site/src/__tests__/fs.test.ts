import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { copyDir, findMonorepoRoot, getScriptDir, resolveTemplateDir } from '../fs';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'substrate-fs-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('findMonorepoRoot', () => {
  it('walks up until it finds packages/, examples/ and package.json', () => {
    mkdirSync(join(root, 'packages', 'cli', 'src'), { recursive: true });
    mkdirSync(join(root, 'examples'));
    writeFileSync(join(root, 'package.json'), '{}');
    expect(findMonorepoRoot(join(root, 'packages', 'cli', 'src'))).toBe(root);
  });

  it('returns null when no ancestor looks like the monorepo', () => {
    mkdirSync(join(root, 'a', 'packages'), { recursive: true });
    expect(findMonorepoRoot(join(root, 'a'))).toBeNull();
    expect(findMonorepoRoot('/')).toBeNull();
  });
});

describe('resolveTemplateDir', () => {
  it('prefers examples/<name> inside the monorepo', () => {
    expect(resolveTemplateDir('/x/y', 'northstar', '/repo')).toBe('/repo/examples/northstar');
  });

  it('uses the bundled templates/ directory when present', () => {
    const scriptDir = join(root, 'dist');
    mkdirSync(join(root, 'templates', 'northstar'), { recursive: true });
    expect(resolveTemplateDir(scriptDir, 'northstar', null)).toBe(
      join(root, 'templates', 'northstar'),
    );
  });

  it('falls back to ../../examples/<name>', () => {
    const scriptDir = join(root, 'pkg', 'src');
    expect(resolveTemplateDir(scriptDir, 'northstar', null)).toBe(
      join(root, 'examples', 'northstar'),
    );
  });
});

describe('copyDir', () => {
  it('copies nested files and skips build artefacts', () => {
    const src = join(root, 'src');
    mkdirSync(join(src, 'deep', 'er'), { recursive: true });
    mkdirSync(join(src, 'node_modules'));
    mkdirSync(join(src, '.turbo'));
    writeFileSync(join(src, 'a.txt'), 'A');
    writeFileSync(join(src, 'deep', 'er', 'b.txt'), 'B');
    writeFileSync(join(src, 'x.tsbuildinfo'), '{}');
    writeFileSync(join(src, 'node_modules', 'c.txt'), 'C');
    const dest = join(root, 'dest');
    copyDir(src, dest);
    expect(readFileSync(join(dest, 'a.txt'), 'utf-8')).toBe('A');
    expect(readFileSync(join(dest, 'deep', 'er', 'b.txt'), 'utf-8')).toBe('B');
    expect(() => readFileSync(join(dest, 'x.tsbuildinfo'))).toThrow();
    expect(() => readFileSync(join(dest, 'node_modules', 'c.txt'))).toThrow();
    expect(() => readFileSync(join(dest, '.turbo'))).toThrow();
  });
});

describe('getScriptDir', () => {
  it('returns the directory of a file URL', () => {
    expect(getScriptDir('file:///opt/app/src/cli.ts')).toBe('/opt/app/src');
  });
});
