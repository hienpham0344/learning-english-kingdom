import { neon } from '@neondatabase/serverless';
import { Pool } from 'pg';
import { getDatabaseEnv } from '@/server/config/env';

export type SqlQueryFn = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<Record<string, any>[]>;

declare global {
  var __ptSqlFn: SqlQueryFn | undefined;
  var __ptSqlUrl: string | undefined;
  var __ptPgPool: Pool | undefined;
}

export function isLocalPostgresUrl(databaseUrl: string): boolean {
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === 'host.docker.internal' ||
      parsed.searchParams.get('sslmode')?.toLowerCase() === 'disable'
    );
  } catch {
    return false;
  }
}

function createLocalPgSql(databaseUrl: string): SqlQueryFn {
  const pool = new Pool({ connectionString: databaseUrl, ssl: false });
  globalThis.__ptPgPool = pool;

  return async (strings, ...values) => {
    let text = strings[0];
    for (let i = 0; i < values.length; i += 1) {
      text += `$${i + 1}${strings[i + 1]}`;
    }
    const result = await pool.query(text, values);
    return result.rows;
  };
}

export function getSql(): SqlQueryFn {
  const { DATABASE_URL: databaseUrl } = getDatabaseEnv();
  if (globalThis.__ptSqlUrl !== databaseUrl) {
    const pool = globalThis.__ptPgPool;
    if (pool) void pool.end().catch(() => {});
    globalThis.__ptPgPool = undefined;
    globalThis.__ptSqlFn = undefined;
    globalThis.__ptEnsureSeedPromise = undefined;
    globalThis.__ptSqlUrl = databaseUrl;
  }
  return (globalThis.__ptSqlFn ??= isLocalPostgresUrl(databaseUrl)
    ? createLocalPgSql(databaseUrl)
    : (neon(databaseUrl) as unknown as SqlQueryFn));
}
