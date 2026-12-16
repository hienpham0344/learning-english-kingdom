import { neon } from '@neondatabase/serverless';
import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureSchemaAndSeed } from '@/server/db/bootstrap';
import { getSql, isLocalPostgresUrl } from '@/server/db/client';
import { ensureSchema } from '@/server/db/schema';
import { seedDatabase } from '@/server/db/seed';

vi.mock('@neondatabase/serverless', () => ({ neon: vi.fn(() => vi.fn()) }));
vi.mock('pg', () => ({
  Pool: vi.fn(() => ({ query: vi.fn(), end: vi.fn().mockResolvedValue(undefined) })),
}));
vi.mock('@/server/db/schema', () => ({ ensureSchema: vi.fn() }));
vi.mock('@/server/db/seed', () => ({ seedDatabase: vi.fn() }));

const localUrl = 'postgresql://localhost:5432/learning';
const neonUrl = 'postgresql://example.neon.tech/learning?sslmode=require';

describe('isLocalPostgresUrl', () => {
  it.each([
    [neonUrl, false],
    [localUrl, true],
    ['postgresql://127.0.0.1/learning', true],
    ['postgresql://[::1]:5432/learning', true],
    ['postgresql://host.docker.internal/learning', true],
    ['postgresql://postgres/learning?sslmode=disable', true],
    ['postgresql://postgres/learning?sslmode=DISABLE', true],
    ['postgresql://localhost.example.org/learning', false],
    ['invalid URL', false],
  ] as const)('classifies %s as local = %s', (url, expected) => {
    expect(isLocalPostgresUrl(url)).toBe(expected);
  });
});

describe('database client lifecycle', () => {
  beforeEach(() => {
    vi.stubEnv('DATABASE_URL', localUrl);
    vi.stubGlobal('__ptSqlFn', undefined);
    vi.stubGlobal('__ptSqlUrl', undefined);
    vi.stubGlobal('__ptPgPool', undefined);
    vi.stubGlobal('__ptEnsureSeedPromise', undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('binds values to numbered parameters and returns rows from one local pool', async () => {
    const sql = getSql();
    const pool = globalThis.__ptPgPool!;
    expect(Pool).toHaveBeenCalledWith({ connectionString: localUrl, ssl: false });
    expect(getSql()).toBe(sql);
    expect(Pool).toHaveBeenCalledTimes(1);
    const rows = [{ id: 7 }];
    pool.query = vi.fn().mockResolvedValue({ rows });
    const name = "O'Brien";
    expect(await sql`SELECT id FROM players WHERE name = ${name} AND score > ${42}`).toBe(rows);
    expect(pool.query).toHaveBeenCalledWith(
      'SELECT id FROM players WHERE name = $1 AND score > $2',
      [name, 42],
    );
    expect(neon).not.toHaveBeenCalled();
  });

  it.each([neonUrl, 'postgresql://127.0.0.1/another'])(
    'closes the previous pool and invalidates bootstrap when switching to %s',
    (url) => {
      const sql = getSql();
      const pool = globalThis.__ptPgPool!;
      const seeded = Promise.resolve();
      globalThis.__ptEnsureSeedPromise = seeded;
      expect(getSql()).toBe(sql);
      expect(globalThis.__ptEnsureSeedPromise).toBe(seeded);
      expect(pool.end).not.toHaveBeenCalled();

      vi.stubEnv('DATABASE_URL', url);
      const next = getSql();
      expect(next).not.toBe(sql);
      expect(getSql()).toBe(next);
      expect(pool.end).toHaveBeenCalledTimes(1);
      expect(globalThis.__ptEnsureSeedPromise).toBeUndefined();
      expect(globalThis.__ptSqlUrl).toBe(url);
      if (url === neonUrl) {
        expect(neon).toHaveBeenCalledWith(url);
        expect(globalThis.__ptPgPool).toBeUndefined();
      } else {
        expect(Pool).toHaveBeenCalledTimes(2);
        expect(globalThis.__ptPgPool).not.toBe(pool);
      }
    },
  );

  it('rechecks the URL before reusing a completed bootstrap', async () => {
    vi.stubEnv('DATABASE_URL', neonUrl);
    await ensureSchemaAndSeed();
    vi.stubEnv('DATABASE_URL', localUrl);
    await ensureSchemaAndSeed();
    await ensureSchemaAndSeed();
    expect(ensureSchema).toHaveBeenCalledTimes(2);
    expect(seedDatabase).toHaveBeenCalledTimes(2);
    expect(Pool).toHaveBeenCalledTimes(1);
  });

  it('never seeds the new database from an old, slow schema initialization', async () => {
    let finishOld!: () => void;
    vi.mocked(ensureSchema).mockReturnValueOnce(new Promise<void>((resolve) => {
      finishOld = resolve;
    }));
    const old = ensureSchemaAndSeed();
    vi.stubEnv('DATABASE_URL', neonUrl);
    await ensureSchemaAndSeed();
    finishOld();
    await expect(old).rejects.toThrow('Database changed');
    await ensureSchemaAndSeed();
    expect(ensureSchema).toHaveBeenCalledTimes(2);
    expect(seedDatabase).toHaveBeenCalledTimes(1);
  });
});
