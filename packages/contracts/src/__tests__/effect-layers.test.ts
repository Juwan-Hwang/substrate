import { Effect } from 'effect';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AIService,
  ConsoleLoggerLayer,
  createAILayer,
  createDatabaseLayer,
  DatabaseError,
  DatabaseService,
  LoggerService,
  NotFoundError,
  runEffect,
  ValidationError,
} from '../effect';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('error types', () => {
  it('carry tags and their context', () => {
    const cause = new Error('conn reset');
    expect(new DatabaseError(cause, 'SELECT 1')).toMatchObject({
      _tag: 'DatabaseError',
      cause,
      query: 'SELECT 1',
    });
    expect(new DatabaseError(cause).query).toBeUndefined();
    expect(new ValidationError('email', 'invalid')).toMatchObject({
      _tag: 'ValidationError',
      field: 'email',
      message: 'invalid',
    });
    expect(new NotFoundError('article', 'hello')).toMatchObject({
      _tag: 'NotFoundError',
      resource: 'article',
      id: 'hello',
    });
  });
});

describe('ConsoleLoggerLayer', () => {
  it('routes each level to the matching console method', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
    const program = Effect.gen(function* () {
      const log = yield* LoggerService;
      log.info('hello', { a: 1 });
      log.warn('careful');
      log.error('boom', { code: 500 });
      log.metric('latency', 12);
      return log._tag;
    });
    await expect(runEffect(program, { logger: ConsoleLoggerLayer })).resolves.toBe('LoggerService');
    expect(info).toHaveBeenCalledWith('[info] hello', { a: 1 });
    expect(warn).toHaveBeenCalledWith('[warn] careful', '');
    expect(error).toHaveBeenCalledWith('[error] boom', { code: 500 });
    expect(debug).toHaveBeenCalledWith('[metric] latency = 12');
  });
});

describe('createDatabaseLayer / createAILayer', () => {
  it('provide the injected implementations to programs', async () => {
    const querySpy = vi.fn(
      async (_sql: string, _params?: unknown[]): Promise<unknown[]> => [{ id: 1 }],
    );
    const query = <T>(sql: string, params?: unknown[]) => querySpy(sql, params) as Promise<T[]>;
    const insert = async <T>(_t: string, data: Record<string, unknown>) =>
      ({ ...data, id: 2 }) as T;
    async function* stream() {
      yield 'a';
      yield 'b';
    }
    const generateText = vi.fn(async (model: string, prompt: string) => `${model}:${prompt}`);

    const program = Effect.gen(function* () {
      const db = yield* DatabaseService;
      const ai = yield* AIService;
      const rows = yield* Effect.promise(() => db.query<{ id: number }>('SELECT 1', [1]));
      const created = yield* Effect.promise(() => db.insert('t', { name: 'x' }));
      const text = yield* Effect.promise(() => ai.generateText('m', 'p'));
      const chunks: string[] = [];
      yield* Effect.promise(async () => {
        for await (const c of ai.streamText('m', 'p')) chunks.push(c);
      });
      return { rows, created, text, chunks, tags: [db._tag, ai._tag] };
    });

    const result = await runEffect(program, {
      database: createDatabaseLayer({ query, insert }),
      ai: createAILayer({ generateText, streamText: stream }),
    });
    expect(result).toEqual({
      rows: [{ id: 1 }],
      created: { name: 'x', id: 2 },
      text: 'm:p',
      chunks: ['a', 'b'],
      tags: ['DatabaseService', 'AIService'],
    });
    expect(querySpy).toHaveBeenCalledWith('SELECT 1', [1]);
  });

  it('rejects when the program fails with a typed error', async () => {
    const program = Effect.fail(new NotFoundError('article', 'missing'));
    await expect(runEffect(program, {})).rejects.toThrow();
  });
});
