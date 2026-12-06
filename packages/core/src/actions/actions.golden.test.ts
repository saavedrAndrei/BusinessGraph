// Every DB-backed action test lives in this one file on purpose: each test file pays its own
// PGlite cold migration, and running more of them in parallel pushes the existing
// `createTestDb` cold-start check (testing/ontology.testdb.test.ts, < 3 s) over its limit.
// DB-free checks are in actions.rules.test.ts (input schemas) and actions.events.test.ts
// (C-06 payload shapes); policy checks are in policy/policy.test.ts.
//
// Covers AC1 (registry), AC3 (rules, version), AC4 (positions), AC5 (one event per success,
// lane freshness, failures write nothing, atomicity), AC6 (injected clock) and SPEC §6
// GC-04..GC-07 at core level. Fixture rows have no events, so every event comes from actions.
import { asc, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { event, item, lane } from '../db/schema.js';
import { uuidv7 } from '../ids.js';
import { EventPayload } from '../ontology/types.js';
import { setupFixture, snapshot, T0, type Fixture } from './actions.fixture.test.js';
import { deriveDoneAt } from './done-at.js';
import { runAction } from './run-action.js';

let f: Fixture;
beforeEach(async () => {
  f = await setupFixture();
});
afterEach(async () => {
  await f.t.close();
});

const DAY = 86_400_000;
const allEvents = (fx: Fixture) => fx.t.db.select().from(event).orderBy(asc(event.seq));
const eventsFor = (fx: Fixture, id: string) =>
  fx.t.db.select().from(event).where(eq(event.objectId, id)).orderBy(asc(event.seq));
const laneOf = async (fx: Fixture, id: string) =>
  (await fx.t.db.select().from(lane).where(eq(lane.id, id)))[0];
const getItem = async (fx: Fixture, id: string) =>
  (await fx.t.db.select().from(item).where(eq(item.id, id)))[0];
const create = (fx: Fixture, title: unknown, stage = 'next', phaseId = fx.phases.p1) =>
  runAction(fx.ctx, fx.actors.kenji, 'item.create', {
    laneId: fx.lanes.kenji,
    phaseId,
    title,
    stage,
  });

// ------------------------------------------------------------------ golden cases

describe('GC-05 cross-lane-write-denied', () => {
  it('Kenji moving Amara’s item and creating in her lane are both FORBIDDEN; nothing changes', async () => {
    const laneBefore = await laneOf(f, f.lanes.amara);
    const itemsBefore = await f.t.db.select().from(item).where(eq(item.laneId, f.lanes.amara));
    const move = await runAction(f.ctx, f.actors.kenji, 'item.move', {
      itemId: f.items.berthScreen,
      toStage: 'done',
      version: 1,
    });
    const created = await runAction(f.ctx, f.actors.kenji, 'item.create', {
      laneId: f.lanes.amara,
      phaseId: f.phases.p2,
      title: 'Usability test with two operators',
      stage: 'next',
    });
    expect(!move.ok && move.error.code).toBe('FORBIDDEN');
    expect(!created.ok && created.error.code).toBe('FORBIDDEN');
    expect(await laneOf(f, f.lanes.amara)).toEqual(laneBefore);
    expect(await f.t.db.select().from(item).where(eq(item.laneId, f.lanes.amara))).toEqual(
      itemsBefore,
    );
    expect(await allEvents(f)).toHaveLength(0);
  });
});

describe('GC-06 done-items-rules', () => {
  it('delete of a done item → RULE_VIOLATION; then move to now succeeds; history shows the move', async () => {
    const del = await runAction(f.ctx, f.actors.kenji, 'item.delete', {
      itemId: f.items.dqChecks,
      version: 1,
    });
    expect(!del.ok && del.error).toMatchObject({
      code: 'RULE_VIOLATION',
      details: { rule: 'done_items_cannot_be_deleted' },
    });
    expect((await getItem(f, f.items.dqChecks))?.stage).toBe('done');

    const move = await runAction(f.ctx, f.actors.kenji, 'item.move', {
      itemId: f.items.dqChecks,
      toStage: 'now',
      version: 1,
    });
    expect(move.ok && move.result.item.stage).toBe('now');
    const history = await eventsFor(f, f.items.dqChecks);
    expect(history.map((e) => [e.action, e.payload.before?.stage, e.payload.after?.stage])).toEqual(
      [['item.move', 'done', 'now']],
    );
  });
});

describe('GC-07 version-conflict', () => {
  it('second move with the old version → VERSION_CONFLICT; exactly one move event', async () => {
    const input = { itemId: f.items.backfill, toStage: 'done', version: 1 };
    const first = await runAction(f.ctx, f.actors.kenji, 'item.move', input);
    expect(first.ok).toBe(true);
    const second = await runAction(f.ctx, f.actors.kenji, 'item.move', input);
    expect(!second.ok && second.error.code).toBe('VERSION_CONFLICT');
    const history = await eventsFor(f, f.items.backfill);
    expect(history.filter((e) => e.action === 'item.move')).toHaveLength(1);
  });
});

describe('GC-04 at core level (bonus)', () => {
  it('create, move, move → three events by Kenji', async () => {
    const c = await create(f, 'Expose shipments API for operator app', 'next', f.phases.p2);
    if (!c.ok) throw new Error('create failed');
    const id = c.result.item.id;
    const k = f.actors.kenji;
    const m1 = await runAction(f.ctx, k, 'item.move', { itemId: id, toStage: 'now', version: 1 });
    const m2 = await runAction(f.ctx, k, 'item.move', { itemId: id, toStage: 'done', version: 2 });
    expect(m1.ok && m2.ok).toBe(true);
    const history = await eventsFor(f, id);
    expect(history.map((e) => e.action)).toEqual(['item.create', 'item.move', 'item.move']);
    expect(history.every((e) => e.actorId === k.id)).toBe(true);
  });
});

// ------------------------------------------------------------------ registry (AC1)

describe('registry (AC1)', () => {
  it('unknown action name → NOT_FOUND, nothing written', async () => {
    const before = await snapshot(f);
    const r = await runAction(f.ctx, f.actors.kenji, 'item.explode', {});
    expect(r).toEqual({ ok: false, error: { code: 'NOT_FOUND', message: 'Unknown action' } });
    expect(await snapshot(f)).toEqual(before);
  });

  it('success has the C-02 shape { ok, result, eventId }', async () => {
    const r = await create(f, 'Expose shipments API for operator app', 'next', f.phases.p2);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r).sort()).toEqual(['eventId', 'ok', 'result']);
    expect(r.result.item).toMatchObject({
      laneId: f.lanes.kenji,
      phaseId: f.phases.p2,
      title: 'Expose shipments API for operator app',
      stage: 'next',
      position: 0,
      version: 1,
      doneAt: null,
    });
  });

  it('unexpected errors → INTERNAL with no details; the raw error goes to onInternalError', async () => {
    // Same DB (the actor check still reads it), but the transaction fails with a DB-ish error.
    const db = Object.create(f.ctx.db) as typeof f.ctx.db;
    db.transaction = () => Promise.reject(new Error('relation "secret_table" does not exist'));
    const r = await runAction({ ...f.ctx, db }, f.actors.kenji, 'item.rename', {
      itemId: f.items.backfill,
      title: 'x',
      version: 1,
    });
    expect(r).toEqual({ ok: false, error: { code: 'INTERNAL', message: 'Internal error' } });
    expect(JSON.stringify(r)).not.toContain('secret_table');
    expect(f.internalErrors).toHaveLength(1);
  });
});

// ------------------------------------------------------------------ rules (AC3)

describe('title rule through runAction (AC3)', () => {
  it('stores the trimmed title; exactly 200 characters is accepted', async () => {
    const r = await create(f, '  Run Phase 2 kickoff  ');
    expect(r.ok && r.result.item.title).toBe('Run Phase 2 kickoff');
    expect((await create(f, 'x'.repeat(200))).ok).toBe(true);
  });

  it('a blank title → VALIDATION_FAILED with details.title, nothing written', async () => {
    const before = await snapshot(f);
    const r = await create(f, '   ');
    expect(!r.ok && r.error.code).toBe('VALIDATION_FAILED');
    expect(!r.ok && r.error.details).toHaveProperty('title');
    expect(await snapshot(f)).toEqual(before);
  });

  it('rename trims too and bumps the version', async () => {
    const ok = await runAction(f.ctx, f.actors.kenji, 'item.rename', {
      itemId: f.items.backfill,
      title: ' Backfill 2024 shipments ',
      version: 1,
    });
    expect(ok.ok && ok.result.item).toMatchObject({ title: 'Backfill 2024 shipments', version: 2 });
  });
});

describe('phase rule (AC3)', () => {
  it.each([
    ['a phase of another project', 'q1'],
    ['a random phase id', 'random'],
  ])('%s → RULE_VIOLATION phase_not_in_project', async (_label, which) => {
    const before = await snapshot(f);
    const r = await create(f, 'Wrong phase', 'next', which === 'q1' ? f.phases.q1 : uuidv7());
    expect(!r.ok && r.error).toEqual({
      code: 'RULE_VIOLATION',
      message: 'The phase does not belong to this project',
      details: { rule: 'phase_not_in_project' },
    });
    expect(await snapshot(f)).toEqual(before);
  });
});

describe('done items (D-012, AC3)', () => {
  it('rename of a done item and move out of done are allowed', async () => {
    const k = f.actors.kenji;
    const rn = await runAction(f.ctx, k, 'item.rename', {
      itemId: f.items.dqChecks,
      title: 'Build DQ checks',
      version: 1,
    });
    expect(rn.ok).toBe(true);
    const mv = await runAction(f.ctx, k, 'item.move', {
      itemId: f.items.dqChecks,
      toStage: 'now',
      version: 2,
    });
    expect(mv.ok && mv.result.item).toMatchObject({ stage: 'now', version: 3, doneAt: null });
  });

  it('a non-done item can be deleted', async () => {
    const r = await runAction(f.ctx, f.actors.kenji, 'item.delete', {
      itemId: f.items.backfill,
      version: 1,
    });
    expect(r.ok && r.result).toEqual({ deletedItemId: f.items.backfill });
    expect(await getItem(f, f.items.backfill)).toBeUndefined();
  });
});

describe('version (AC3)', () => {
  it.each([
    ['item.rename', { title: 'x' }],
    ['item.move', { toStage: 'done' }],
    ['item.delete', {}],
  ])('%s with a stale version → VERSION_CONFLICT, nothing written', async (name, extra) => {
    const before = await snapshot(f);
    const r = await runAction(f.ctx, f.actors.kenji, name, {
      itemId: f.items.backfill,
      version: 2,
      ...extra,
    });
    expect(!r.ok && r.error.code).toBe('VERSION_CONFLICT');
    expect(await snapshot(f)).toEqual(before);
  });
});

// ------------------------------------------------------------------ positions (AC4)

describe('positions (AC4)', () => {
  it('create appends 0, 1, 2 in an empty column, and after existing items', async () => {
    const positions = [];
    for (const title of ['a', 'b', 'c']) {
      const r = await create(f, title, 'next');
      positions.push(r.ok ? r.result.item.position : -1);
    }
    expect(positions).toEqual([0, 1, 2]);
    const done = await create(f, 'Second done', 'done');
    expect(done.ok && done.result.item.position).toBe(1);
  });

  it('move appends to the end of the target column', async () => {
    await create(f, 'n0', 'next');
    await create(f, 'n1', 'next');
    const r = await runAction(f.ctx, f.actors.kenji, 'item.move', {
      itemId: f.items.backfill,
      toStage: 'next',
      version: 1,
    });
    expect(r.ok && r.result.item).toMatchObject({ stage: 'next', position: 2, version: 2 });
  });

  it('move to the current stage re-appends it after the others (plan review Q2)', async () => {
    const a = await create(f, 'n0', 'next');
    await create(f, 'n1', 'next');
    if (!a.ok) throw new Error('setup');
    const r = await runAction(f.ctx, f.actors.kenji, 'item.move', {
      itemId: a.result.item.id,
      toStage: 'next',
      version: 1,
    });
    expect(r.ok && r.result.item).toMatchObject({ stage: 'next', position: 2, version: 2 });
    expect(await eventsFor(f, a.result.item.id)).toHaveLength(2);
  });

  it('two concurrent creates get distinct consecutive positions', async () => {
    // PGlite runs on one connection and serializes transactions, so this checks the position
    // arithmetic, not the lane lock. Locking is covered by actions.postgres.test.ts (M2).
    const [a, b] = await Promise.all([create(f, 'p', 'next'), create(f, 'q', 'next')]);
    const ps = [a, b].map((r) => (r.ok ? r.result.item.position : -1)).sort();
    expect(ps).toEqual([0, 1]);
  });
});

// ------------------------------------------------------------------ events (AC5)

describe('one event per success, stored as built (AC5)', () => {
  it('create / rename / move / delete each write exactly one event with the C-06 payload', async () => {
    const k = f.actors.kenji;
    const c = await create(f, 'Expose shipments API for operator app', 'next', f.phases.p2);
    if (!c.ok) throw new Error(JSON.stringify(c));
    const id = c.result.item.id;
    f.time.advance(1000);
    const r = await runAction(f.ctx, k, 'item.rename', {
      itemId: id,
      title: 'Expose shipments API',
      version: 1,
    });
    f.time.advance(1000);
    const m = await runAction(f.ctx, k, 'item.move', { itemId: id, toStage: 'now', version: 2 });
    f.time.advance(1000);
    const d = await runAction(f.ctx, k, 'item.delete', { itemId: id, version: 3 });
    if (!r.ok || !m.ok || !d.ok) throw new Error('action failed');

    const evs = await allEvents(f);
    expect(evs.map((e) => [e.id, e.action, e.objectId, e.actorId, e.orgId])).toEqual([
      [c.eventId, 'item.create', id, k.id, f.orgId],
      [r.eventId, 'item.rename', id, k.id, f.orgId],
      [m.eventId, 'item.move', id, k.id, f.orgId],
      [d.eventId, 'item.delete', id, k.id, f.orgId],
    ]);
    const iso = (ms: number) => new Date(T0.getTime() + ms).toISOString();
    expect(evs[0]?.payload).toEqual({
      before: null,
      after: {
        id,
        laneId: f.lanes.kenji,
        phaseId: f.phases.p2,
        title: 'Expose shipments API for operator app',
        stage: 'next',
        position: 0,
        version: 1,
        createdAt: iso(0),
        updatedAt: iso(0),
      },
    });
    expect(evs[2]?.payload).toEqual({
      before: {
        id,
        stage: 'next',
        title: 'Expose shipments API',
        position: 0,
        version: 2,
        updatedAt: iso(1000),
      },
      after: {
        id,
        stage: 'now',
        title: 'Expose shipments API',
        position: 1,
        version: 3,
        updatedAt: iso(2000),
      },
    });
    expect(evs[3]?.payload.after).toBeNull();
    expect(evs.map((e) => e.occurredAt.toISOString())).toEqual([
      iso(0),
      iso(1000),
      iso(2000),
      iso(3000),
    ]);
    for (const e of evs) expect(EventPayload.safeParse(e.payload).success).toBe(true);
  });
});

describe('clock and lane freshness (AC5, AC6)', () => {
  it('item.updatedAt = lane.lastUpdatedAt = event.occurredAt = the clock, read once', async () => {
    f.time.advance(DAY);
    const at = new Date(T0.getTime() + DAY);
    const readsBefore = f.time.reads();
    const r = await runAction(f.ctx, f.actors.kenji, 'item.move', {
      itemId: f.items.backfill,
      toStage: 'done',
      version: 1,
    });
    expect(f.time.reads() - readsBefore).toBe(1);
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.result.item.updatedAt).toBe(at.toISOString());
    expect(r.result.item.doneAt).toBe(at.toISOString());
    expect((await laneOf(f, f.lanes.kenji))?.lastUpdatedAt).toEqual(at);
    expect((await allEvents(f))[0]?.occurredAt).toEqual(at);
    expect((await laneOf(f, f.lanes.amara))?.lastUpdatedAt).toEqual(
      new Date('2026-12-01T09:00:00.000Z'),
    );
  });

  it('delete also updates lane freshness', async () => {
    const r = await runAction(f.ctx, f.actors.kenji, 'item.delete', {
      itemId: f.items.backfill,
      version: 1,
    });
    expect(r.ok).toBe(true);
    expect((await laneOf(f, f.lanes.kenji))?.lastUpdatedAt).toEqual(T0);
  });

  it('failures before the lane lock never read the clock', async () => {
    const readsBefore = f.time.reads();
    await runAction(f.ctx, f.actors.amara, 'item.move', {
      itemId: f.items.backfill,
      toStage: 'done',
      version: 1,
    });
    await runAction(f.ctx, f.actors.kenji, 'item.move', {
      itemId: 'nope',
      toStage: 'done',
      version: 1,
    });
    expect(f.time.reads()).toBe(readsBefore);
  });
});

describe('failures write nothing (AC5)', () => {
  it('every error code leaves item, lane and event unchanged', async () => {
    const cases: Array<[string, unknown, string]> = [
      ['item.nope', {}, 'NOT_FOUND'],
      ['item.move', { itemId: f.items.interview, toStage: 'done', version: 1 }, 'NOT_FOUND'],
      ['item.move', { itemId: f.items.berthScreen, toStage: 'done', version: 1 }, 'FORBIDDEN'],
      ['item.rename', { itemId: f.items.backfill, title: '', version: 1 }, 'VALIDATION_FAILED'],
      ['item.delete', { itemId: f.items.dqChecks, version: 1 }, 'RULE_VIOLATION'],
      [
        'item.create',
        { laneId: f.lanes.kenji, phaseId: f.phases.q1, title: 'x', stage: 'now' },
        'RULE_VIOLATION',
      ],
      ['item.move', { itemId: f.items.backfill, toStage: 'done', version: 9 }, 'VERSION_CONFLICT'],
    ];
    for (const [name, input, expected] of cases) {
      const before = await snapshot(f);
      const r = await runAction(f.ctx, f.actors.kenji, name, input);
      expect(r.ok ? 'OK' : r.error.code, `${name} ${JSON.stringify(input)}`).toBe(expected);
      expect(await snapshot(f)).toEqual(before);
    }
  });

  it('if the event insert fails, the item and lane changes roll back (atomicity)', async () => {
    // Test-only trigger on this cloned DB (not a migration).
    await f.t.client.exec(`
      CREATE FUNCTION t004_fail_event() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'simulated event failure'; END $$;
      CREATE TRIGGER t004_fail_event BEFORE INSERT ON event
        FOR EACH ROW EXECUTE FUNCTION t004_fail_event();
    `);
    const before = await snapshot(f);
    f.time.advance(DAY);
    const r = await runAction(f.ctx, f.actors.kenji, 'item.move', {
      itemId: f.items.backfill,
      toStage: 'done',
      version: 1,
    });
    expect(r).toEqual({ ok: false, error: { code: 'INTERNAL', message: 'Internal error' } });
    expect(f.internalErrors).toHaveLength(1);
    expect(await snapshot(f)).toEqual(before);
    expect(await getItem(f, f.items.backfill)).toMatchObject({
      stage: 'now',
      version: 1,
      position: 0,
    });
  });
});

// ------------------------------------------------------------------ doneAt

describe('doneAt (C-01 derived rule, shared deriveDoneAt helper)', () => {
  // Independent replay of the C-01 rule over the stored event log.
  function replay(evs: Awaited<ReturnType<typeof allEvents>>, id: string): string | null {
    let last: string | null = null;
    for (const e of evs) {
      if (e.objectId !== id) continue;
      const { before, after } = e.payload;
      if (after?.stage === 'done' && (before === null || before.stage !== 'done')) {
        last = e.occurredAt.toISOString();
      }
    }
    return last;
  }

  it('matches the replayed rule across create-in-done, done→now→done, rename, same-stage move', async () => {
    const c = await create(f, 'Ingest shipment feed', 'done');
    if (!c.ok) throw new Error('setup');
    const id = c.result.item.id;
    const results: Array<string | null> = [c.result.item.doneAt];
    const steps: Array<[string, Record<string, unknown>]> = [
      ['item.move', { toStage: 'now' }],
      ['item.move', { toStage: 'done' }],
      ['item.rename', { title: 'Ingest shipment feed v2' }],
      ['item.move', { toStage: 'done' }],
    ];
    let version = 1;
    for (const [name, extra] of steps) {
      f.time.advance(DAY);
      const r = await runAction(f.ctx, f.actors.kenji, name, { itemId: id, version, ...extra });
      if (!r.ok || !('item' in r.result)) throw new Error(JSON.stringify(r));
      version = r.result.item.version;
      results.push(r.result.item.doneAt);
    }
    const day = (n: number) => new Date(T0.getTime() + n * DAY).toISOString();
    expect(results).toEqual([T0.toISOString(), null, day(2), day(2), day(2)]);
    expect(replay(await allEvents(f), id)).toBe(day(2));
    expect(await deriveDoneAt(f.t.db, { id, stage: 'done' })).toBe(day(2));
    expect(await deriveDoneAt(f.t.db, { id, stage: 'now' })).toBeNull();
  });
});
