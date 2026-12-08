// Picks the database for the API process. Fails closed outside explicit local dev.
// - DATABASE_URL set: real Postgres. Migrations stay a deploy step (`npm run db:migrate`).
// - Local dev (`isLocalDev`: CG_LOCAL_DEV=1, DEMO_MODE=true, not production, not Vercel):
//   in-memory PGlite, migrated and seeded with the C-07 demo (T-006); the Status Agent token
//   is logged once.
// - Anything else: throw.
import { createDb, createPgliteDb, type DbHandle, type PostgresOptions } from '@cg/core/db';
import { seedDemo } from '@cg/core/seed';
import { isLocalDev, type Env } from './auth/config.js';

export const PGLITE_NOTICE = 'db: in-memory PGlite, seeded with the C-07 demo';
export const AGENT_TOKEN_NOTICE = 'db: Status Agent token (shown once): ';

export async function openDb(
  env: Env,
  log: (line: string) => void = (line) => {
    console.info(line);
  },
  dbOptions: PostgresOptions = {},
): Promise<DbHandle> {
  const url = env['DATABASE_URL'];
  if (url) return createDb({ url, ...dbOptions });

  if (!isLocalDev(env)) {
    throw new Error(
      'openDb: DATABASE_URL is required. In-memory PGlite is only used for local dev ' +
        '(CG_LOCAL_DEV=1 and DEMO_MODE=true, NODE_ENV not production, not on Vercel).',
    );
  }
  const handle = await createPgliteDb();
  await handle.migrate();
  const { agentToken } = await seedDemo(handle.db, { now: new Date() });
  log(PGLITE_NOTICE);
  log(AGENT_TOKEN_NOTICE + agentToken);
  return handle;
}
