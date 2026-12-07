// Race safety over HTTP on a real MVCC Postgres. Gated on TEST_DATABASE_URL (never DATABASE_URL);
// creates a temporary database and drops it afterwards. Needs CREATEDB. The temp-db helper is
// copied from core's actions.postgres.test.ts (plan review Q4: no new core export).
import { uuidv7 } from '@cg/core';
import { createDb, event, item, type DbHandle } from '@cg/core/db';
import { seedDemo } from '@cg/core/seed';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { cookiePair, signIn, TEST_PASSCODE, testConfig } from '../auth/test-fixture.js';
import { DEMO_NOW } from '../test-support/seeded-app.js';

const adminUrl = process.env['TEST_DATABASE_URL'];

async function withTempDb(fn: (h: DbHandle) => Promise<void>): Promise<void> {
  if (!adminUrl) return;
  const dbName = `cg_t008_${uuidv7().replaceAll('-', '').slice(-12)}`;
  const admin = await createDb({ url: adminUrl });
  await admin.db.execute(sql.raw(`CREATE DATABASE ${dbName}`));
  try {
    const url = new URL(adminUrl);
    url.pathname = `/${dbName}`;
    const target = await createDb({ url: url.toString() });
    try {
      await target.migrate();
      await fn(target);
    } finally {
      await target.close();
    }
  } finally {
    await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS ${dbName}`));
    await admin.close();
  }
}

describe.skipIf(!adminUrl)('HTTP actions on real Postgres (TEST_DATABASE_URL)', () => {
  it('10 parallel moves on one version: one 200, nine 409; parallel creates get distinct positions', async () => {
    await withTempDb(async ({ db }) => {
      const seed = await seedDemo(db, { now: DEMO_NOW });
      const app = createApp({ db, config: testConfig(), now: () => DEMO_NOW, log: () => {} });
      const cookie = cookiePair(
        await signIn(app, { actorId: seed.actors.kenji.id, passcode: TEST_PASSCODE }),
      );
      const post = (name: string, input: unknown) =>
        Promise.resolve(
          app.request(`/api/actions/${name}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-cg-csrf': '1', cookie },
            body: JSON.stringify({ input }),
          }),
        );
      const itemId = seed.items['backfill'] ?? '';
      const eventsBefore = (await db.select().from(event)).length;
      const moves = await Promise.all(
        Array.from({ length: 10 }, () =>
          post('item.move', { itemId, toStage: 'done', version: 1 }),
        ),
      );
      expect(moves.map((r) => r.status).sort()).toEqual([200, ...Array<number>(9).fill(409)]);
      expect((await db.select().from(event)).length).toBe(eventsBefore + 1);

      const creates = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          post('item.create', {
            laneId: seed.lanes.kenji,
            phaseId: seed.phases.p2,
            title: `Parallel task ${String(i)}`,
            stage: 'next',
          }),
        ),
      );
      expect(creates.every((r) => r.status === 200)).toBe(true);
      const nextItems = (await db.select().from(item)).filter(
        (r) => r.laneId === seed.lanes.kenji && r.stage === 'next',
      );
      const positions = nextItems.map((r) => r.position);
      expect(new Set(positions).size).toBe(positions.length);
      expect(nextItems.filter((r) => r.title.startsWith('Parallel task'))).toHaveLength(10);
    });
  });
});
