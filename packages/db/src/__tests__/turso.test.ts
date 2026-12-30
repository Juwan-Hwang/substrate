import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const inner = {
    execute: vi.fn(async (stmt: unknown) => ({ rows: [], stmt })),
    batch: vi.fn(async (stmts: unknown[], mode?: string) => ({ stmts, mode })),
    close: vi.fn(),
    protocol: 'http',
  };
  return {
    inner,
    createClient: vi.fn(() => inner),
    drizzle: vi.fn((_client: unknown, _opts: unknown) => ({
      query: { entities: {} },
      select: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    })),
  };
});

vi.mock('@libsql/client', () => ({ createClient: h.createClient }));
vi.mock('drizzle-orm/libsql', () => ({ drizzle: h.drizzle }));

import { createTursoReadClient, createTursoReadReplica } from '../turso';

const config = { url: 'libsql://replica.turso.io', authToken: 'tok' };

beforeEach(() => {
  h.inner.execute.mockClear();
  h.inner.batch.mockClear();
  h.createClient.mockClear();
});

describe('createTursoReadReplica', () => {
  it('exposes only the read surface of drizzle', () => {
    const db = createTursoReadReplica(config);
    expect(h.createClient).toHaveBeenCalledWith(config);
    expect(h.drizzle).toHaveBeenCalledWith(
      h.inner,
      expect.objectContaining({ schema: expect.any(Object) }),
    );
    expect(Object.keys(db).sort()).toEqual(['query', 'select']);
    expect(db).not.toHaveProperty('insert');
  });
});

describe('createTursoReadClient', () => {
  it('passes reads through, including CTE selects and object statements', async () => {
    const client = createTursoReadClient(config);
    await client.execute('SELECT * FROM entities');
    await client.execute({ sql: 'select 1', args: [] });
    await client.execute('WITH recent AS (SELECT * FROM e) SELECT * FROM recent');
    await client.execute("SELECT 'DELETE' AS word");
    expect(h.inner.execute).toHaveBeenCalledTimes(4);
    expect(h.inner.execute).toHaveBeenCalledWith({ sql: 'select 1', args: [] });
  });

  it.each([
    'INSERT INTO e VALUES (1)',
    '  update e set a = 1',
    'DELETE FROM e',
    'drop table e',
    'CREATE TABLE x (a)',
    'ALTER TABLE e ADD b',
    'REPLACE INTO e VALUES (1)',
    'PRAGMA writable_schema = 1',
  ])('blocks write statement %j', async (sql) => {
    const client = createTursoReadClient(config);
    await expect(client.execute(sql)).rejects.toThrow(/Write operation blocked/);
    await expect(client.execute({ sql, args: [] })).rejects.toThrow(/read-only replica/);
    expect(h.inner.execute).not.toHaveBeenCalled();
  });

  it.each([
    '/* harmless */ DELETE FROM e',
    '-- comment\nDROP TABLE e',
    'WITH doomed AS (SELECT id FROM e) DELETE FROM e WHERE id IN doomed',
    'with x as (select 1) insert into e select * from x',
  ])('cannot be bypassed with leading comments or CTEs: %j', async (sql) => {
    const client = createTursoReadClient(config);
    await expect(client.execute(sql)).rejects.toThrow(/Write operation blocked/);
    expect(h.inner.execute).not.toHaveBeenCalled();
  });

  it('truncates long SQL in the error message', async () => {
    const client = createTursoReadClient(config);
    const sql = `INSERT INTO e VALUES (${'x'.repeat(200)})`;
    await expect(client.execute(sql)).rejects.toThrow(`Attempted SQL: ${sql.slice(0, 80)}…`);
  });

  it('checks every statement in a batch and forwards the transaction mode', async () => {
    const client = createTursoReadClient(config);
    await client.batch(['SELECT 1', { sql: 'SELECT 2', args: [] }], 'read');
    expect(h.inner.batch).toHaveBeenCalledWith(['SELECT 1', { sql: 'SELECT 2', args: [] }], 'read');
    await expect(client.batch(['SELECT 1', { sql: 'DELETE FROM e', args: [] }])).rejects.toThrow(
      /blocked in batch/,
    );
    await expect(client.batch(['UPDATE e SET a = 1'])).rejects.toThrow(/blocked in batch/);
    expect(h.inner.batch).toHaveBeenCalledTimes(1);
  });

  it('forwards every other property to the underlying client', () => {
    const client = createTursoReadClient(config);
    expect(client.protocol).toBe('http');
    client.close();
    expect(h.inner.close).toHaveBeenCalled();
  });
});
