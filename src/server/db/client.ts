import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { getDatabaseEnv } from '@/server/config/env';

declare global {
  var __ptNeonSql: NeonQueryFunction<false, false> | undefined;
}

export function getSql(): NeonQueryFunction<false, false> {
  return (globalThis.__ptNeonSql ??= neon(getDatabaseEnv().DATABASE_URL));
}
