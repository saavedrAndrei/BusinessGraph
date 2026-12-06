// Picks the database for the API process. Fails closed outside local dev.
// - DATABASE_URL set: real Postgres. Migrations stay a deploy step (`npm run db:migrate`).
// - Local demo dev (DEMO_MODE=true, not production, not Vercel): in-memory PGlite, migrated.
// - Anything else: throw.
import { createDb, createPgliteDb, type DbHandle } from '@cg/core/db';
import type { Env } from './auth/config.js';

export const PGLITE_NOTICE = 'db: in-memory PGlite, empty until seeded (T-006)';

export async function openDb(
  env: Env,
  log: (line: string) => void = (line) => {
    console.info(line);
  },
): Promise<DbHandle> {
  const url = env['DATABASE_URL'];
  if (url) return createDb({ url });

  const localDemo =
    env['DEMO_MODE'] === 'true' && env['NODE_ENV'] !== 'production' && env['VERCEL'] !== '1';
  if (!localDemo) {
    throw new Error(
      'openDb: DATABASE_URL is required. In-memory PGlite is only used for local dev ' +
        '(DEMO_MODE=true, NODE_ENV not production, not on Vercel).',
    );
  }
  const handle = await createPgliteDb();
  await handle.migrate();
  log(PGLITE_NOTICE);
  return handle;
}
