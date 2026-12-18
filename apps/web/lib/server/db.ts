import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { drizzle as drizzlePostgres } from 'drizzle-orm/postgres-js';
import { migrate as migratePostgres } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import * as schema from '@/db/schema';
import { dataPath } from './env';

/**
 * With DATABASE_URL set (on the server) we use a real PostgreSQL.
 * Without it (local development) we use PGlite: the same PostgreSQL, embedded,
 * stored in data/pglite, so nothing needs to be installed.
 */
function createDb() {
  const migrationsFolder = path.join(process.cwd(), 'db', 'migrations');
  const url = process.env.DATABASE_URL;
  if (url) {
    const client = postgres(url, { max: 10 });
    const db = drizzlePostgres({ client, schema });
    return { db, ready: migratePostgres(db, { migrationsFolder }), pglite: null };
  }
  const client = new PGlite(dataPath('pglite'));
  const db = drizzlePglite({ client, schema }) as unknown as ReturnType<typeof drizzlePostgres<typeof schema>>;
  const ready = migratePglite(drizzlePglite({ client, schema }), { migrationsFolder });
  return { db, ready, pglite: client };
}

type DbHolder = ReturnType<typeof createDb>;
type Db = DbHolder['db'];
const globalForDb = globalThis as unknown as { unoDb?: DbHolder };

/** One instance per process (also across hot reloads), created on first use, not on import. */
function holder(): DbHolder {
  return (globalForDb.unoDb ??= createDb());
}

export const db: Db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = holder().db as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});

/** Resolves once migrations are applied. */
export function dbReady(): Promise<void> {
  return holder().ready;
}

/** The embedded database, or null when a real PostgreSQL (DATABASE_URL) is used. */
export function embeddedDb(): PGlite | null {
  return holder().pglite;
}

export { schema };
