// Database handles. The driver is always explicit:
// - createDb({ url }): real Postgres (local or Neon) via postgres.js. Throws without a URL;
//   there is no silent fallback, so a deployment missing DATABASE_URL fails loudly.
// - createPgliteDb(): in-memory PGlite for local dev and tests only.
// Drivers load via dynamic import so neither ends up in a bundle that doesn't call it.
//
// Reset (C-06, T-006): events are append-only and DELETE/TRUNCATE on `event` raise. Reset by
// `DROP SCHEMA public CASCADE; DROP SCHEMA drizzle CASCADE; CREATE SCHEMA public;` (or by
// recreating the database), then `migrate()` and seed.
import { fileURLToPath } from 'node:url';
import type { PGlite } from '@electric-sql/pglite';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema.js';

/** Drizzle database typed with the ontology schema; same type for every driver. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DbHandle {
  db: Db;
  /** Applies every migration in packages/core/drizzle (idempotent). */
  migrate(): Promise<void>;
  close(): Promise<void>;
}

export interface PgliteDbHandle extends DbHandle {
  client: PGlite;
}

/** Correct from both src/db/ and dist/db/. */
export const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

export async function createDb(options: { url: string | undefined }): Promise<DbHandle> {
  const { url } = options;
  if (!url) {
    throw new Error(
      'createDb: a Postgres connection URL is required (set DATABASE_URL). ' +
        'For local dev or tests, call createPgliteDb() explicitly.',
    );
  }
  const [{ default: postgres }, { drizzle }, { migrate }] = await Promise.all([
    import('postgres'),
    import('drizzle-orm/postgres-js'),
    import('drizzle-orm/postgres-js/migrator'),
  ]);
  const client = postgres(url, { max: 5, onnotice: () => undefined });
  const db = drizzle({ client, schema });
  return {
    db,
    migrate: () => migrate(db, { migrationsFolder }),
    close: () => client.end(),
  };
}

/** New in-memory PGlite database (not migrated yet). */
export async function createPgliteDb(): Promise<PgliteDbHandle> {
  const { PGlite } = await import('@electric-sql/pglite');
  return wrapPglite(new PGlite());
}

/** Wraps an existing PGlite client (for example a clone) in a handle. */
export async function wrapPglite(client: PGlite): Promise<PgliteDbHandle> {
  const [{ drizzle }, { migrate }] = await Promise.all([
    import('drizzle-orm/pglite'),
    import('drizzle-orm/pglite/migrator'),
  ]);
  const db = drizzle({ client, schema });
  return {
    db,
    client,
    migrate: () => migrate(db, { migrationsFolder }),
    close: () => client.close(),
  };
}
