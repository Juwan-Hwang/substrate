import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { rewriteFile } from '../fs';
import { contentHeading, contentNoun, contentTypeName, slugify, titleCase } from '../helpers';

describe('slugify / titleCase', () => {
  it('normalises arbitrary input into a kebab-case slug', () => {
    expect(slugify('  My Great Site!! 2027 ')).toBe('my-great-site-2027');
    expect(slugify('---')).toBe('');
  });

  it('round-trips a slug into a display title', () => {
    expect(titleCase('my-great-site')).toBe('My Great Site');
    expect(titleCase('a--b')).toBe('A B');
  });
});

describe('content model helpers', () => {
  it('maps article and generic models to their names', () => {
    expect(contentNoun('article')).toBe('articles');
    expect(contentTypeName('article')).toBe('Article');
    expect(contentHeading('generic')).toBe('Content');
  });
});

describe('rewriteFile', () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('applies replacements in order and ignores missing files', () => {
    dir = mkdtempSync(join(tmpdir(), 'css-'));
    const file = join(dir, 'a.txt');
    writeFileSync(file, 'Northstar is northstar');
    rewriteFile(file, [
      [/Northstar/g, 'Acme'],
      [/northstar/g, 'acme'],
    ]);
    expect(readFileSync(file, 'utf-8')).toBe('Acme is acme');
    expect(() => rewriteFile(join(dir as string, 'missing.txt'), [])).not.toThrow();
  });
});
