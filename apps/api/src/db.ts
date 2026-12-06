// Picks the database for the API process. Fails closed outside explicit local dev.
// - DATABASE_URL set: real Postgres. Migrations stay a deploy step (`npm run db:migrate`).
// - Local dev (`isLocalDev`: CG_LOCAL_DEV=1, DEMO_MODE=true, not production, not Vercel):
//   in-memory PGlite, migrated.
// - Anything else: throw.
import { createDb, createPgliteDb, type DbHandle } from '@cg/core/db';
import { isLocalDev, type Env } from './auth/config.js';

export const PGLITE_NOTICE = 'db: in-memory PGlite, empty until seeded (T-006)';

export async function openDb(
  env: Env,
  log: (line: string) => void = (line) => {
    console.info(line);
  },
): Promise<DbHandle> {
  const url = env['DATABASE_URL'];
  if (url) return createDb({ url });

  if (!isLocalDev(env)) {
    throw new Error(
      'openDb: DATABASE_URL is required. In-memory PGlite is only used for local dev ' +
        '(CG_LOCAL_DEV=1 and DEMO_MODE=true, NODE_ENV not production, not on Vercel).',
    );
  }
  const handle = await createPgliteDb();
  await handle.migrate();
  log(PGLITE_NOTICE);
  return handle;
}
