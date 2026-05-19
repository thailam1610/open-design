import { neon, Pool } from '@neondatabase/serverless';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import { drizzle as drizzleNeonHttp } from 'drizzle-orm/neon-http';
import * as schema from './schema';

export type Database = ReturnType<typeof drizzleNeon<typeof schema>>;
export type DatabaseHttp = ReturnType<typeof drizzleNeonHttp<typeof schema>>;

interface ClientOptions {
  /**
   * Postgres connection string. Required. For local dev point at a
   * docker-compose Postgres; for production use a Neon pooler URL.
   */
  databaseUrl: string;

  /**
   * Use the HTTP (request-per-query) driver. Required when running
   * inside Vercel Edge runtime. Defaults to false (WebSocket pool).
   *
   * The HTTP driver does NOT support multi-statement transactions; if
   * you need a transaction call `getDb({ edge: false })`.
   */
  edge?: boolean;
}

const cache: { node: Database | null; http: DatabaseHttp | null } = {
  node: null,
  http: null,
};

export function getDb(options: ClientOptions & { edge: true }): DatabaseHttp;
export function getDb(options: ClientOptions & { edge?: false }): Database;
export function getDb(options: ClientOptions): Database | DatabaseHttp {
  if (!options.databaseUrl) {
    throw new Error('cloud-db: databaseUrl is required');
  }
  if (options.edge) {
    if (cache.http) return cache.http;
    const sqlClient = neon(options.databaseUrl);
    cache.http = drizzleNeonHttp(sqlClient, { schema });
    return cache.http;
  }
  if (cache.node) return cache.node;
  const pool = new Pool({ connectionString: options.databaseUrl });
  cache.node = drizzleNeon(pool, { schema });
  return cache.node;
}

/**
 * Resets the cached clients. Tests only.
 */
export function __resetDbForTests(): void {
  cache.node = null;
  cache.http = null;
}

export { schema };
