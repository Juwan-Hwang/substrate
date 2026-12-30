import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const answers: string[] = [];
const question = vi.fn(async (_prompt: string) => answers.shift() ?? '');
const close = vi.fn();
const createInterface = vi.fn(() => ({ question, close }));

vi.mock('node:readline/promises', () => ({ createInterface }));

const { ask, askChannel, askContentModel, askPreset, closePrompts } = await import('../prompts');

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  answers.length = 0;
  question.mockClear();
  close.mockClear();
  createInterface.mockClear();
});
afterEach(() => {
  closePrompts();
  vi.restoreAllMocks();
});

describe('ask', () => {
  it('shows the default, trims input and falls back to the default', async () => {
    answers.push('  hello  ', '   ');
    expect(await ask('Name', 'def')).toBe('hello');
    expect(question).toHaveBeenLastCalledWith('Name (def): ');
    expect(await ask('Name', 'def')).toBe('def');
    answers.push('');
    expect(await ask('No default')).toBe('');
    expect(question).toHaveBeenLastCalledWith('No default: ');
  });

  it('reuses one readline interface until closed', async () => {
    answers.push('a', 'b', 'c');
    await ask('q');
    await ask('q');
    expect(createInterface).toHaveBeenCalledTimes(1);
    closePrompts();
    expect(close).toHaveBeenCalledTimes(1);
    closePrompts();
    expect(close).toHaveBeenCalledTimes(1);
    await ask('q');
    expect(createInterface).toHaveBeenCalledTimes(2);
  });
});

describe('askPreset', () => {
  it('accepts a menu number, a preset name, or falls back to the default', async () => {
    answers.push('3');
    expect(await askPreset()).toBe('ai-archive');
    answers.push('realtime');
    expect(await askPreset()).toBe('realtime');
    answers.push('99');
    expect(await askPreset('graphics')).toBe('graphics');
    answers.push('nonsense');
    expect(await askPreset()).toBe('minimal');
    answers.push('');
    expect(await askPreset('reference')).toBe('reference');
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('reference'));
  });
});

describe('askContentModel', () => {
  it('accepts a menu number, a model name, or falls back to generic', async () => {
    answers.push('2');
    expect(await askContentModel()).toBe('article');
    answers.push('none');
    expect(await askContentModel()).toBe('none');
    answers.push('0');
    expect(await askContentModel('article')).toBe('generic');
    answers.push('');
    expect(await askContentModel('article')).toBe('article');
  });
});

describe('askChannel', () => {
  it('maps 2/latest to latest and everything else to canary', async () => {
    answers.push('2', 'latest', '1', 'whatever');
    expect(await askChannel()).toBe('latest');
    expect(await askChannel()).toBe('latest');
    expect(await askChannel()).toBe('canary');
    expect(await askChannel()).toBe('canary');
  });
});
