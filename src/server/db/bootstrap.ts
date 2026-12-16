import { ensureSchema } from './schema';
import { seedDatabase } from './seed';

declare global {
  var __ptEnsureSeedPromise: Promise<void> | undefined;
}

async function runSchemaAndSeedInternal(): Promise<void> {
  await ensureSchema();
  await seedDatabase();
}

export async function ensureSchemaAndSeed(): Promise<void> {
  if (!globalThis.__ptEnsureSeedPromise) {
    globalThis.__ptEnsureSeedPromise = runSchemaAndSeedInternal().catch((err) => {
      globalThis.__ptEnsureSeedPromise = undefined;
      throw err;
    });
  }
  return globalThis.__ptEnsureSeedPromise;
}
