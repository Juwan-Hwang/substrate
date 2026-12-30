import { describe, expect, it, vi } from 'vitest';
import {
  createNoopTransactionManager,
  createPgTransactionManager,
  getTransactionClient,
} from '../transaction';

function makePool(opts: { failOn?: string } = {}) {
  const log: string[] = [];
  const client = {
    id: 'c1',
    query: vi.fn(async (sql: string) => {
      log.push(sql);
      if (opts.failOn === sql) throw new Error(`${sql} failed`);
      return {};
    }),
    release: vi.fn(() => log.push('release')),
  };
  const pool = { connect: vi.fn(async () => client) };
  return { pool, client, log };
}

describe('createPgTransactionManager', () => {
  it('wraps the callback in BEGIN/COMMIT and exposes the ambient client', async () => {
    const { pool, client, log } = makePool();
    const tm = createPgTransactionManager(pool);
    expect(getTransactionClient()).toBeUndefined();
    const result = await tm.transaction(async (c) => {
      expect(c).toBe(client);
      expect(getTransactionClient()).toBe(client);
      await c.query('INSERT 1');
      return 42;
    });
    expect(result).toBe(42);
    expect(log).toEqual(['BEGIN', 'INSERT 1', 'COMMIT', 'release']);
    expect(getTransactionClient()).toBeUndefined();
  });

  it('is re-entrant: nested transactions reuse the outer client', async () => {
    const { pool, log } = makePool();
    const tm = createPgTransactionManager(pool);
    await tm.transaction(async () => {
      await tm.transaction(async (inner) => {
        await inner.query('NESTED');
      });
    });
    expect(pool.connect).toHaveBeenCalledTimes(1);
    expect(log).toEqual(['BEGIN', 'NESTED', 'COMMIT', 'release']);
  });

  it('rolls back, releases and rethrows the original error', async () => {
    const { pool, log } = makePool();
    const tm = createPgTransactionManager(pool);
    await expect(
      tm.transaction(async () => {
        throw new Error('business rule');
      }),
    ).rejects.toThrow('business rule');
    expect(log).toEqual(['BEGIN', 'ROLLBACK', 'release']);
  });

  it('surfaces the original error even if ROLLBACK fails', async () => {
    const { pool, log } = makePool({ failOn: 'ROLLBACK' });
    const tm = createPgTransactionManager(pool);
    await expect(
      tm.transaction(async () => {
        throw new Error('original');
      }),
    ).rejects.toThrow('original');
    expect(log.at(-1)).toBe('release');
  });

  it('rolls back when COMMIT fails', async () => {
    const { pool, log } = makePool({ failOn: 'COMMIT' });
    const tm = createPgTransactionManager(pool);
    await expect(tm.transaction(async () => 'x')).rejects.toThrow('COMMIT failed');
    expect(log).toEqual(['BEGIN', 'COMMIT', 'ROLLBACK', 'release']);
  });

  it('isolates concurrent transactions', async () => {
    const a = makePool();
    const b = makePool();
    const seen: unknown[] = [];
    await Promise.all([
      createPgTransactionManager(a.pool).transaction(async () => {
        await new Promise((r) => setTimeout(r, 5));
        seen.push(getTransactionClient());
      }),
      createPgTransactionManager(b.pool).transaction(async () => {
        seen.push(getTransactionClient());
      }),
    ]);
    expect(seen).toEqual([b.client, a.client]);
  });
});

describe('createNoopTransactionManager', () => {
  it('just runs the callback', async () => {
    const tm = createNoopTransactionManager<undefined>();
    const cb = vi.fn(async (client: undefined) => client);
    expect(await tm.transaction(cb)).toBeUndefined();
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
