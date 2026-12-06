import { eq, getTableColumns, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7 } from '../ids.js';
import * as types from '../ontology/types.js';
import { createTestDb, type TestDb } from '../testing/index.js';
import { actor, actorToken, event, item, lane, phase, project, projectMember } from './schema.js';

async function pgCode(p: PromiseLike<unknown>): Promise<string | undefined> {
  try {
    await p;
  } catch (e) {
    const err = (e instanceof Error && e.cause instanceof Error ? e.cause : e) as {
      code?: unknown;
    };
    return typeof err.code === 'string' ? err.code : 'unknown';
  }
  return undefined;
}
const CHECK = '23514';
const UNIQUE = '23505';
const FK = '23503';

const orgId = uuidv7();

async function seedLane(t: TestDb) {
  const [person] = await t.db
    .insert(actor)
    .values({ orgId, kind: 'person', displayName: 'Kenji Sato', ownerActorId: null })
    .returning();
  const [proj] = await t.db
    .insert(project)
    .values({ orgId, name: 'Harbor Ops Rollout' })
    .returning();
  if (!person || !proj) throw new Error('seed failed');
  const [ph] = await t.db
    .insert(phase)
    .values({ orgId, projectId: proj.id, name: 'Data foundation', ordinal: 1 })
    .returning();
  const [ln] = await t.db
    .insert(lane)
    .values({ orgId, projectId: proj.id, actorId: person.id })
    .returning();
  if (!ph || !ln) throw new Error('seed failed');
  return { person, proj, ph, ln };
}

let t: TestDb;
beforeEach(async () => {
  t = await createTestDb();
});
afterEach(async () => {
  await t.close();
});

describe('ontology tables', () => {
  it('creates the 8 R1 tables, each with org_id NOT NULL', async () => {
    const rows = await t.client.query<{ table_name: string; is_nullable: string }>(
      `SELECT table_name, is_nullable FROM information_schema.columns
       WHERE table_schema = 'public' AND column_name = 'org_id' ORDER BY table_name`,
    );
    expect(rows.rows).toEqual(
      ['actor', 'actor_token', 'event', 'item', 'lane', 'phase', 'project', 'project_member'].map(
        (table_name) => ({ table_name, is_nullable: 'NO' }),
      ),
    );
  });

  it('stores no done_at: doneAt is derived', async () => {
    expect(Object.keys(getTableColumns(item))).not.toContain('doneAt');
    const cols = await t.client.query(
      `SELECT 1 FROM information_schema.columns WHERE column_name = 'done_at'`,
    );
    expect(cols.rows).toHaveLength(0);
  });

  it('matches the Zod C-01 keys (minus doneAt, plus DB-only orgId)', () => {
    const keys = (o: object) => Object.keys(o).sort();
    expect(keys(getTableColumns(actor))).toEqual(keys(types.Actor.shape));
    expect(keys(getTableColumns(project))).toEqual(keys(types.Project.shape));
    expect(keys(getTableColumns(phase))).toEqual(keys({ ...types.Phase.shape, orgId: 1 }));
    expect(keys(getTableColumns(lane))).toEqual(keys({ ...types.Lane.shape, orgId: 1 }));
    expect(keys(getTableColumns(item))).toEqual(
      keys({ ...types.Item.omit({ doneAt: true }).shape, orgId: 1 }),
    );
    expect(keys(getTableColumns(event))).toEqual(keys(types.Event.shape));
  });
});

describe('ontology constraints', () => {
  it('checks stage, kind, agent owner, ordinal, position and scopes', async () => {
    const { person, proj, ph, ln } = await seedLane(t);
    const base = { orgId, laneId: ln.id, phaseId: ph.id, title: 'x', position: 0 };
    expect(
      await pgCode(
        t.db.execute(sql`INSERT INTO item (id, org_id, lane_id, phase_id, title, stage, position)
      VALUES (${uuidv7()}, ${orgId}, ${ln.id}, ${ph.id}, 'x', 'blocked', 0)`),
      ),
    ).toBe(CHECK);
    expect(await pgCode(t.db.insert(item).values({ ...base, stage: 'now', position: -1 }))).toBe(
      CHECK,
    );
    expect(await pgCode(t.db.insert(item).values({ ...base, stage: 'now' }))).toBeUndefined();
    expect(
      await pgCode(
        t.db.execute(
          sql`INSERT INTO actor (id, org_id, kind, display_name) VALUES (${uuidv7()}, ${orgId}, 'robot', 'X')`,
        ),
      ),
    ).toBe(CHECK);
    // An agent needs an owner; a person must not have one.
    expect(
      await pgCode(
        t.db.insert(actor).values({ orgId, kind: 'agent', displayName: 'Status Agent' }),
      ),
    ).toBe(CHECK);
    expect(
      await pgCode(
        t.db
          .insert(actor)
          .values({ orgId, kind: 'person', displayName: 'Ana Ríos', ownerActorId: person.id }),
      ),
    ).toBe(CHECK);
    expect(
      await pgCode(
        t.db
          .insert(actor)
          .values({ orgId, kind: 'agent', displayName: 'Status Agent', ownerActorId: person.id }),
      ),
    ).toBeUndefined();
    expect(
      await pgCode(
        t.db.insert(phase).values({ orgId, projectId: proj.id, name: 'P0', ordinal: 0 }),
      ),
    ).toBe(CHECK);
    expect(
      await pgCode(
        t.db.insert(actorToken).values({
          orgId,
          actorId: person.id,
          tokenHash: 'a'.repeat(64),
          scopes: ['write'],
        }),
      ),
    ).toBe(CHECK);
    const [token] = await t.db
      .insert(actorToken)
      .values({ orgId, actorId: person.id, tokenHash: 'b'.repeat(64) })
      .returning();
    expect(token?.scopes).toEqual(['read']);
    expect(
      await pgCode(
        t.db.insert(actorToken).values({ orgId, actorId: person.id, tokenHash: 'b'.repeat(64) }),
      ),
    ).toBe(UNIQUE);
  });

  it('allows one lane per (project, actor) and one phase per (project, ordinal)', async () => {
    const { person, proj } = await seedLane(t);
    expect(
      await pgCode(t.db.insert(lane).values({ orgId, projectId: proj.id, actorId: person.id })),
    ).toBe(UNIQUE);
    expect(
      await pgCode(
        t.db.insert(phase).values({ orgId, projectId: proj.id, name: 'Dup', ordinal: 1 }),
      ),
    ).toBe(UNIQUE);
    await t.db
      .insert(projectMember)
      .values({ orgId, projectId: proj.id, actorId: person.id, role: 'lead' });
    expect(
      await pgCode(
        t.db
          .insert(projectMember)
          .values({ orgId, projectId: proj.id, actorId: person.id, role: 'member' }),
      ),
    ).toBe(UNIQUE);
    expect(
      await pgCode(
        t.db.execute(sql`INSERT INTO project_member (org_id, project_id, actor_id, role)
          VALUES (${orgId}, ${proj.id}, ${uuidv7()}, 'owner')`),
      ),
    ).toBe(CHECK);
  });

  it('enforces foreign keys without cascading deletes', async () => {
    const { person, ph, ln } = await seedLane(t);
    expect(
      await pgCode(
        t.db.insert(item).values({
          orgId,
          laneId: uuidv7(),
          phaseId: ph.id,
          title: 'x',
          stage: 'now',
          position: 0,
        }),
      ),
    ).toBe(FK);
    const [it1] = await t.db
      .insert(item)
      .values({ orgId, laneId: ln.id, phaseId: ph.id, title: 'x', stage: 'now', position: 0 })
      .returning();
    if (!it1) throw new Error('insert failed');
    await t.db.insert(event).values({
      orgId,
      actorId: person.id,
      action: 'item.create',
      objectType: 'item',
      objectId: it1.id,
      payload: { before: null, after: { id: it1.id, stage: 'now', title: 'x' } },
    });
    // Deleting the item keeps its history (object_id has no FK).
    await t.db.delete(item).where(eq(item.id, it1.id));
    expect(await t.db.select().from(event).where(eq(event.objectId, it1.id))).toHaveLength(1);
    // An actor with events (and a lane) cannot be deleted.
    expect(await pgCode(t.db.delete(actor).where(eq(actor.id, person.id)))).toBe(FK);
    // A lane with items cannot be deleted either (no cascade).
    await t.db
      .insert(item)
      .values({ orgId, laneId: ln.id, phaseId: ph.id, title: 'y', stage: 'next', position: 0 });
    expect(await pgCode(t.db.delete(lane).where(eq(lane.id, ln.id)))).toBe(FK);
    const fks = await t.client.query<{ delete_rule: string }>(
      `SELECT DISTINCT delete_rule FROM information_schema.referential_constraints
       WHERE constraint_schema = 'public'`,
    );
    expect(fks.rows).toEqual([{ delete_rule: 'NO ACTION' }]);
  });

  it('numbers events with an increasing bigserial seq and round-trips timestamps', async () => {
    const { person } = await seedLane(t);
    const at = new Date('2026-12-06T10:00:00.000Z');
    const objectId = uuidv7();
    const rows = await t.db
      .insert(event)
      .values(
        [1, 2, 3].map(() => ({
          orgId,
          occurredAt: at,
          actorId: person.id,
          action: 'item.rename' as const,
          objectType: 'item' as const,
          objectId,
          payload: { before: { id: objectId, title: 'a' }, after: { id: objectId, title: 'b' } },
        })),
      )
      .returning();
    const seqs = rows.map((r) => r.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
    expect(new Set(seqs).size).toBe(3);
    expect(typeof seqs[0]).toBe('number');
    expect(rows[0]?.occurredAt.toISOString()).toBe('2026-12-06T10:00:00.000Z');
    expect(rows[0]?.payload).toEqual({
      before: { id: objectId, title: 'a' },
      after: { id: objectId, title: 'b' },
    });
    const seqType = await t.client.query<{ data_type: string; column_default: string }>(
      `SELECT data_type, column_default FROM information_schema.columns
       WHERE table_name = 'event' AND column_name = 'seq'`,
    );
    expect(seqType.rows[0]?.data_type).toBe('bigint');
    expect(seqType.rows[0]?.column_default).toMatch(/^nextval\(/);
  });
});
