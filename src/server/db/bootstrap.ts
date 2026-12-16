import { getSql, type SqlQueryFn } from './client';
import { ensureSchema } from './schema';
import { seedDatabase } from './seed';

declare global {
  var __ptEnsureSeedPromise: Promise<void> | undefined;
}

async function runSchemaAndSeedInternal(sql: SqlQueryFn): Promise<void> {
  await ensureSchema();
  if (getSql() !== sql) {
    throw new Error('Database changed during schema initialization');
  }
  await seedDatabase();
}

export async function ensureSchemaAndSeed(): Promise<void> {
  // Validate the current URL before reusing work from a previous request.
  const sql = getSql();
  if (!globalThis.__ptEnsureSeedPromise) {
    const pending = runSchemaAndSeedInternal(sql).catch((err) => {
      if (globalThis.__ptEnsureSeedPromise === pending) {
        globalThis.__ptEnsureSeedPromise = undefined;
      }
      throw err;
    });
    globalThis.__ptEnsureSeedPromise = pending;
  }
  return globalThis.__ptEnsureSeedPromise;
}
