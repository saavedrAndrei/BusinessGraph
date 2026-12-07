// Vitest globalSetup (T-017): migrate PGlite once per test run and share the result.
// Writes a `dumpDataDir` snapshot to a fresh temp dir (unique per run, so parallel runs and
// worktrees never collide) and provides its path to the workers as `cgTestDbSnapshot`.
// `createTestDb()` loads it instead of migrating in every test file. Teardown removes the dir.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestProject } from 'vitest/node';
import { createPgliteDb } from '../db/client.js';

// The `cgTestDbSnapshot` key is typed in test-db.ts (the ProvidedContext augmentation lives
// there so every workspace that imports createTestDb sees it).

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const dir = await mkdtemp(join(tmpdir(), `cg-test-db-${String(process.pid)}-`));
  const handle = await createPgliteDb();
  try {
    await handle.migrate();
    const dump = await handle.client.dumpDataDir('none');
    const file = join(dir, 'migrated.tar');
    await writeFile(file, new Uint8Array(await dump.arrayBuffer()));
    project.provide('cgTestDbSnapshot', file);
  } catch (err) {
    await rm(dir, { recursive: true, force: true });
    throw err;
  } finally {
    await handle.close();
  }
  return () => rm(dir, { recursive: true, force: true });
}
