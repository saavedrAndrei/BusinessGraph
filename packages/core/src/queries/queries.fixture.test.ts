// Test-only C-07-shaped fixture for T-007 (fictional names). Items are written through
// `runAction`, so events, positions and lane freshness come from the real write path.
// Lives in a `*.test.ts` file so the build excludes it (same pattern as T-004's fixture).
import { describe, expect, it } from 'vitest';
import type { ActionContext } from '../actions/run-action.js';
import { runAction } from '../actions/run-action.js';
import { T0 } from '../actions/actions.fixture.test.js';
import { actor, lane, phase, project, projectMember } from '../db/schema.js';
import { uuidv7 } from '../ids.js';
import type { Actor, Item, Stage } from '../ontology/types.js';
import { createTestDb, type TestDb } from '../testing/index.js';
import type { QueryContext } from './queries.js';

export const DAY = 24 * 60 * 60 * 1000;
/** Demo now (C-07). `ago(0)` is demo now minus 1 hour, like the seed's `-0`. */
export const DEMO_NOW = T0;
export const ago = (days: number): Date =>
  new Date(DEMO_NOW.getTime() - (days === 0 ? 60 * 60 * 1000 : days * DAY));

export interface QueryFixture {
  t: TestDb;
  q: QueryContext;
  ctx: ActionContext;
  setNow: (d: Date) => void;
  orgId: string;
  actors: { ana: Actor; kenji: Actor; amara: Actor; lucas: Actor; priya: Actor; agent: Actor };
  projects: { harbor: string; internal: string };
  phases: { p1: string; p2: string; q1: string };
  lanes: { ana: string; kenji: string; amara: string; lucas: string; priya: string };
  items: Record<string, string>;
  /** Item deleted from Kenji's lane (history test). */
  deletedKenji: string;
  /** Item deleted from Priya's lane in the hidden project. */
  deletedPriya: string;
}

/**
 * Harbor Ops Rollout (Ana lead, Kenji, Amara, Lucas) and the hidden Internal Tools (Priya).
 * Status Agent is owned by Ana. Clock frozen at demo now when this returns.
 */
export async function setupQueryFixture(): Promise<QueryFixture> {
  const t = await createTestDb();
  const orgId = uuidv7();
  const person = (displayName: string): Actor => ({
    id: uuidv7(),
    orgId,
    kind: 'person',
    displayName,
    ownerActorId: null,
  });
  const ana = person('Ana Ríos');
  const kenji = person('Kenji Sato');
  const amara = person('Amara Okafor');
  const lucas = person('Lucas Weber');
  const priya = person('Priya Nair');
  const agent: Actor = {
    id: uuidv7(),
    orgId,
    kind: 'agent',
    displayName: 'Status Agent',
    ownerActorId: ana.id,
  };
  await t.db.insert(actor).values([ana, kenji, amara, lucas, priya]);
  await t.db.insert(actor).values(agent);

  const harbor = uuidv7();
  const internal = uuidv7();
  await t.db.insert(project).values([
    { id: harbor, orgId, name: 'Harbor Ops Rollout' },
    { id: internal, orgId, name: 'Internal Tools' },
  ]);
  const p1 = uuidv7();
  const p2 = uuidv7();
  const q1 = uuidv7();
  // Phase 2 inserted first so ordinal ordering is actually exercised.
  await t.db.insert(phase).values([
    { id: p2, orgId, projectId: harbor, name: 'Operator app', ordinal: 2 },
    { id: p1, orgId, projectId: harbor, name: 'Data foundation', ordinal: 1 },
    { id: q1, orgId, projectId: internal, name: 'Discovery', ordinal: 1 },
  ]);
  await t.db.insert(projectMember).values([
    { orgId, projectId: harbor, actorId: lucas.id, role: 'member' },
    { orgId, projectId: harbor, actorId: kenji.id, role: 'member' },
    { orgId, projectId: harbor, actorId: ana.id, role: 'lead' },
    { orgId, projectId: harbor, actorId: amara.id, role: 'member' },
    { orgId, projectId: internal, actorId: priya.id, role: 'lead' },
  ]);
  const lanes = {
    ana: uuidv7(),
    kenji: uuidv7(),
    amara: uuidv7(),
    lucas: uuidv7(),
    priya: uuidv7(),
  };
  const old = ago(30);
  await t.db.insert(lane).values([
    { id: lanes.lucas, orgId, projectId: harbor, actorId: lucas.id, lastUpdatedAt: old },
    { id: lanes.kenji, orgId, projectId: harbor, actorId: kenji.id, lastUpdatedAt: old },
    { id: lanes.ana, orgId, projectId: harbor, actorId: ana.id, lastUpdatedAt: old },
    { id: lanes.amara, orgId, projectId: harbor, actorId: amara.id, lastUpdatedAt: old },
    { id: lanes.priya, orgId, projectId: internal, actorId: priya.id, lastUpdatedAt: old },
  ]);

  let now = old;
  const setNow = (d: Date): void => {
    now = d;
  };
  const ctx: ActionContext = { db: t.db, clock: () => now };
  const items: Record<string, string> = {};

  const ok = (r: { ok: boolean; result?: unknown; error?: unknown }): unknown => {
    if (!r.ok) throw new Error(`fixture action failed: ${JSON.stringify(r.error)}`);
    return r.result;
  };
  const create = async (
    who: Actor,
    laneId: string,
    phaseId: string,
    title: string,
    stage: Stage,
    at: Date,
  ): Promise<Item> => {
    setNow(at);
    const { item } = ok(
      await runAction(ctx, who, 'item.create', { laneId, phaseId, title, stage }),
    ) as { item: Item };
    items[title] = item.id;
    return item;
  };
  const move = async (who: Actor, it: Item, toStage: Stage, at: Date): Promise<Item> => {
    setNow(at);
    const { item } = ok(
      await runAction(ctx, who, 'item.move', { itemId: it.id, toStage, version: it.version }),
    ) as { item: Item };
    return item;
  };
  const del = async (who: Actor, it: Item, at: Date): Promise<void> => {
    setNow(at);
    ok(await runAction(ctx, who, 'item.delete', { itemId: it.id, version: it.version }));
  };

  // Ana (last update −1)
  const contract = await create(
    ana,
    lanes.ana,
    p1,
    'Agree data contract with customer',
    'now',
    ago(9),
  );
  await move(ana, contract, 'done', ago(6));
  await create(ana, lanes.ana, p2, 'Draft Phase 2 plan with customer', 'now', ago(3));
  await create(ana, lanes.ana, p2, 'Run Phase 2 kickoff', 'next', ago(1));

  // Kenji (last update −0). "Build data quality checks" is renamed after it is done, and a
  // spike is deleted, so doneAt-after-rename and deleted-item history are both exercised.
  const ingest = await create(kenji, lanes.kenji, p1, 'Ingest shipment feed', 'now', ago(9));
  await move(kenji, ingest, 'done', ago(5));
  const spike = await create(kenji, lanes.kenji, p1, 'Spike on vessel feed', 'next', ago(8));
  await del(kenji, spike, ago(7));
  let dq = await create(kenji, lanes.kenji, p1, 'Build DQ checks', 'now', ago(4));
  dq = await move(kenji, dq, 'done', ago(2));
  setNow(ago(1));
  ok(
    await runAction(ctx, kenji, 'item.rename', {
      itemId: dq.id,
      title: 'Build data quality checks',
      version: dq.version,
    }),
  );
  items['Build data quality checks'] = dq.id;
  await create(kenji, lanes.kenji, p1, 'Backfill 2025 shipments', 'now', ago(3));
  await create(kenji, lanes.kenji, p2, 'Expose shipments API for operator app', 'next', ago(0));

  // Amara (last update −1)
  const vessels = await create(amara, lanes.amara, p1, 'Model vessels and berths', 'now', ago(9));
  await move(amara, vessels, 'done', ago(4));
  await create(amara, lanes.amara, p2, 'Design berth planning screen', 'now', ago(3));
  await create(amara, lanes.amara, p2, 'Usability test with two operators', 'next', ago(1));

  // Lucas (last update −5 → stale, empty Next)
  const workspace = await create(
    lucas,
    lanes.lucas,
    p1,
    'Set up project workspace',
    'now',
    ago(10),
  );
  await move(lucas, workspace, 'done', ago(8));
  await create(lucas, lanes.lucas, p1, 'Fix time zone bug in arrival times', 'now', ago(5));

  // Priya, hidden project
  await create(priya, lanes.priya, q1, 'Interview support team', 'now', ago(2));
  const priyaSpike = await create(priya, lanes.priya, q1, 'Draft survey', 'next', ago(2));
  await del(priya, priyaSpike, ago(2));

  setNow(DEMO_NOW);
  const q: QueryContext = { db: t.db, clock: () => now };
  return {
    t,
    q,
    ctx,
    setNow,
    orgId,
    actors: { ana, kenji, amara, lucas, priya, agent },
    projects: { harbor, internal },
    phases: { p1, p2, q1 },
    lanes,
    items,
    deletedKenji: spike.id,
    deletedPriya: priyaSpike.id,
  };
}

// DB-free on purpose (importers register this too).
describe('T-007 fixture clock helper', () => {
  it('ago(0) is demo now minus one hour', () => {
    expect(DEMO_NOW.getTime() - ago(0).getTime()).toBe(60 * 60 * 1000);
  });
});
