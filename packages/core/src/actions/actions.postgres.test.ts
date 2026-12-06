// Race safety on a real MVCC Postgres (plan review M2). PGlite serializes transactions, so only
// this file exercises the lane `FOR UPDATE` lock. Gated on TEST_DATABASE_URL (never
// DATABASE_URL); creates a temporary database and drops it afterwards. Needs CREATEDB.
import { asc, eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createDb, type DbHandle } from '../db/client.js';
import { actor, event, item, lane, phase, project, projectMember } from '../db/schema.js';
import { uuidv7 } from '../ids.js';
import type { Actor } from '../ontology/types.js';
import { makeClock } from './actions.fixture.test.js';
import { runAction } from './run-action.js';

const adminUrl = process.env['TEST_DATABASE_URL'];

async function withTempDb(fn: (h: DbHandle) => Promise<void>): Promise<void> {
  if (!adminUrl) return;
  const dbName = `cg_t004_${uuidv7().replaceAll('-', '').slice(-12)}`;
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

describe.skipIf(!adminUrl)('actions on real Postgres (TEST_DATABASE_URL)', () => {
  it('parallel moves on one version: exactly one wins; parallel creates get distinct positions', async () => {
    await withTempDb(async ({ db }) => {
      const orgId = uuidv7();
      const kenji: Actor = {
        id: uuidv7(),
        orgId,
        kind: 'person',
        displayName: 'Kenji Sato',
        ownerActorId: null,
      };
      await db.insert(actor).values(kenji);
      const projectId = uuidv7();
      await db.insert(project).values({ id: projectId, orgId, name: 'Harbor Ops Rollout' });
      const phaseId = uuidv7();
      await db
        .insert(phase)
        .values({ id: phaseId, orgId, projectId, name: 'Data foundation', ordinal: 1 });
      await db
        .insert(projectMember)
        .values({ orgId, projectId, actorId: kenji.id, role: 'member' });
      const laneId = uuidv7();
      await db.insert(lane).values({ id: laneId, orgId, projectId, actorId: kenji.id });
      const itemId = uuidv7();
      await db.insert(item).values({
        id: itemId,
        orgId,
        laneId,
        phaseId,
        title: 'Backfill 2025 shipments',
        stage: 'now',
        position: 0,
      });

      const time = makeClock();
      // Each call reads a later time, so out-of-order clock reads would show up below (M1).
      const clock = () => {
        time.advance(1000);
        return time.clock();
      };
      const ctx = { db, clock };

      const moves = await Promise.all([
        runAction(ctx, kenji, 'item.move', { itemId, toStage: 'done', version: 1 }),
        runAction(ctx, kenji, 'item.move', { itemId, toStage: 'next', version: 1 }),
      ]);
      const codes = moves.map((r) => (r.ok ? 'OK' : r.error.code)).sort();
      expect(codes).toEqual(['OK', 'VERSION_CONFLICT']);

      const creates = await Promise.all(
        ['a', 'b', 'c', 'd'].map((title) =>
          runAction(ctx, kenji, 'item.create', { laneId, phaseId, title, stage: 'now' }),
        ),
      );
      const positions = creates.map((r) => (r.ok ? r.result.item.position : -1)).sort();
      expect(new Set(positions).size).toBe(4);
      expect(positions.every((p) => p >= 0)).toBe(true);

      const evs = await db.select().from(event).orderBy(asc(event.seq));
      expect(evs).toHaveLength(5);
      const [laneRow] = await db.select().from(lane).where(eq(lane.id, laneId));
      expect(laneRow?.lastUpdatedAt).toEqual(evs.at(-1)?.occurredAt);
      // occurred_at is monotonic with seq because the clock is read after the lane lock.
      const times = evs.map((e) => e.occurredAt.getTime());
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(new Set(times).size).toBe(times.length);
    });
  });
});
