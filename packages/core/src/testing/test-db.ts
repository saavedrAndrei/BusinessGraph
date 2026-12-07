// Fresh, migrated PGlite database per call. Each test file (Vitest isolates modules per file)
// builds one in-memory template; each call returns an independent clone. Nothing is shared
// between calls, files or worktrees.
//
// T-017: the template loads the migrated snapshot that `global-setup.ts` writes once per run
// (Vitest `inject('cgTestDbSnapshot')`). Without a snapshot (a run outside the configs that
// register the globalSetup), it falls back to migrating here, as before.
import { appendFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import type { PGlite } from '@electric-sql/pglite';
import { createPgliteDb, wrapPglite, type PgliteDbHandle } from '../db/client.js';

export type TestDb = PgliteDbHandle;

declare module 'vitest' {
  export interface ProvidedContext {
    /** Path to the migrated PGlite data-dir tarball written by global-setup.ts. */
    cgTestDbSnapshot: string;
  }
}

let template: Promise<PGlite> | undefined;

async function snapshotPath(): Promise<string | undefined> {
  try {
    const { inject } = await import('vitest');
    return inject('cgTestDbSnapshot');
  } catch {
    return undefined; // not inside a Vitest worker
  }
}

async function buildTemplate(): Promise<PGlite> {
  const path = await snapshotPath();
  if (path) {
    const { PGlite } = await import('@electric-sql/pglite');
    return PGlite.create({ loadDataDir: new Blob([await readFile(path)]) });
  }
  const handle = await createPgliteDb();
  await handle.migrate();
  return handle.client;
}

function getTemplate(): Promise<PGlite> {
  template ??= (async () => {
    const start = performance.now();
    const client = await buildTemplate();
    // Opt-in measurement for tests/time-suite.sh: per-file template setup time in ms.
    const log = process.env['CG_TEST_DB_TIMING_LOG'];
    if (log) appendFileSync(log, `${(performance.now() - start).toFixed(0)}\n`);
    return client;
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
