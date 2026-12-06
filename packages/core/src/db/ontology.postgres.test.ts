// AC 6: migrations run against a real Postgres. Gated on TEST_DATABASE_URL (never DATABASE_URL,
// which may point at the demo or production DB). Non-destructive: it creates a temporary
// database, migrates it, checks it, and drops it. Needs the CREATEDB privilege.
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '../ids.js';
import { createDb } from './client.js';
import { actor, actorToken, event, item, lane, phase, project, projectMember } from './schema.js';

const adminUrl = process.env['TEST_DATABASE_URL'];

describe('createDb', () => {
  it('refuses to run without a URL (no silent fallback)', async () => {
    await expect(createDb({ url: undefined })).rejects.toThrow(/connection URL is required/);
    await expect(createDb({ url: '' })).rejects.toThrow(/createPgliteDb/);
  });
});

describe.skipIf(!adminUrl)('migrations on real Postgres (TEST_DATABASE_URL)', () => {
  it('migrates a temporary database and installs the event guard', async () => {
    if (!adminUrl) return;
    const dbName = `cg_t003_${uuidv7().replaceAll('-', '').slice(-12)}`;
    const admin = await createDb({ url: adminUrl });
    await admin.db.execute(sql.raw(`CREATE DATABASE ${dbName}`));
    try {
      const url = new URL(adminUrl);
      url.pathname = `/${dbName}`;
      const target = await createDb({ url: url.toString() });
      try {
        await target.migrate();
        await target.migrate(); // idempotent
        // Every table exists and is queryable through the Drizzle schema.
        const tables = [actor, project, phase, projectMember, lane, item, event, actorToken];
        for (const table of tables) {
          expect(await target.db.select().from(table).limit(1)).toEqual([]);
        }
        await expect(target.db.execute(sql`TRUNCATE event`)).rejects.toThrow();
      } finally {
        await target.close();
      }
    } finally {
      await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${dbName}`));
      await admin.close();
    }
  });
});
