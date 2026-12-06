// Fresh, migrated PGlite database per call. Migrations run once per test file (Vitest isolates
// modules per file) into an in-memory template; each call returns an independent clone.
// Nothing touches disk, so parallel test files and worktrees share no state.
import type { PGlite } from '@electric-sql/pglite';
import { createPgliteDb, wrapPglite, type PgliteDbHandle } from '../db/client.js';

export type TestDb = PgliteDbHandle;

let template: Promise<PGlite> | undefined;

function getTemplate(): Promise<PGlite> {
  template ??= (async () => {
    const handle = await createPgliteDb();
    await handle.migrate();
    return handle.client;
  })();
  return template;
}

/** Returns a migrated, empty, isolated database. Call `close()` when done. */
export async function createTestDb(): Promise<TestDb> {
  const tpl = await getTemplate();
  // clone() is typed as PGliteInterface but returns a PGlite instance.
  const client = (await tpl.clone()) as PGlite;
  return wrapPglite(client);
}
