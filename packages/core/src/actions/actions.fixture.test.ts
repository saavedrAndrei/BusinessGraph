// Test-only fixture for T-004 (fictional C-07 names). It lives in a `*.test.ts` file so
// tsconfig.build.json's exclude keeps it out of dist/ (plan review m3). The one sanity test
// below also registers in every test file that imports this module; that's harmless.
import { asc } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { actor, event, item, lane, phase, project, projectMember } from '../db/schema.js';
import { uuidv7 } from '../ids.js';
import type { Actor } from '../ontology/types.js';
import { createTestDb, type TestDb } from '../testing/index.js';
import type { ActionContext } from './run-action.js';

export const T0 = new Date('2026-12-06T12:00:00.000Z');

export interface TestClock {
  clock: () => Date;
  advance: (ms: number) => void;
  /** How many times the clock was read. */
  reads: () => number;
}

export function makeClock(start: Date = T0): TestClock {
  let current = start.getTime();
  let count = 0;
  return {
    clock: () => {
      count += 1;
      return new Date(current);
    },
    advance: (ms) => {
      current += ms;
    },
    reads: () => count,
  };
}

export interface Fixture {
  t: TestDb;
  ctx: ActionContext;
  time: TestClock;
  internalErrors: unknown[];
  orgId: string;
  actors: { ana: Actor; kenji: Actor; amara: Actor; priya: Actor; agent: Actor };
  projects: { harbor: string; internal: string };
  phases: { p1: string; p2: string; q1: string };
  lanes: { ana: string; kenji: string; amara: string; priya: string };
  items: { dqChecks: string; backfill: string; berthScreen: string; interview: string };
}

export async function setupFixture(): Promise<Fixture> {
  const t = await createTestDb();
  const orgId = uuidv7();
  const seedAt = new Date('2026-12-01T09:00:00.000Z');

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
  const priya = person('Priya Nair');
  const agent: Actor = {
    id: uuidv7(),
    orgId,
    kind: 'agent',
    displayName: 'Status Agent',
    ownerActorId: ana.id,
  };
  await t.db.insert(actor).values([ana, kenji, amara, priya]);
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
  await t.db.insert(phase).values([
    { id: p1, orgId, projectId: harbor, name: 'Data foundation', ordinal: 1 },
    { id: p2, orgId, projectId: harbor, name: 'Operator app', ordinal: 2 },
    { id: q1, orgId, projectId: internal, name: 'Discovery', ordinal: 1 },
  ]);
  await t.db.insert(projectMember).values([
    { orgId, projectId: harbor, actorId: ana.id, role: 'lead' },
    { orgId, projectId: harbor, actorId: kenji.id, role: 'member' },
    { orgId, projectId: harbor, actorId: amara.id, role: 'member' },
    { orgId, projectId: internal, actorId: priya.id, role: 'lead' },
  ]);
  const lanes = { ana: uuidv7(), kenji: uuidv7(), amara: uuidv7(), priya: uuidv7() };
  await t.db.insert(lane).values([
    { id: lanes.ana, orgId, projectId: harbor, actorId: ana.id, lastUpdatedAt: seedAt },
    { id: lanes.kenji, orgId, projectId: harbor, actorId: kenji.id, lastUpdatedAt: seedAt },
    { id: lanes.amara, orgId, projectId: harbor, actorId: amara.id, lastUpdatedAt: seedAt },
    { id: lanes.priya, orgId, projectId: internal, actorId: priya.id, lastUpdatedAt: seedAt },
  ]);
  const items = {
    dqChecks: uuidv7(),
    backfill: uuidv7(),
    berthScreen: uuidv7(),
    interview: uuidv7(),
  };
  const base = { orgId, version: 1, createdAt: seedAt, updatedAt: seedAt };
  await t.db.insert(item).values([
    {
      ...base,
      id: items.dqChecks,
      laneId: lanes.kenji,
      phaseId: p1,
      title: 'Build data quality checks',
      stage: 'done',
      position: 0,
    },
    {
      ...base,
      id: items.backfill,
      laneId: lanes.kenji,
      phaseId: p1,
      title: 'Backfill 2025 shipments',
      stage: 'now',
      position: 0,
    },
    {
      ...base,
      id: items.berthScreen,
      laneId: lanes.amara,
      phaseId: p2,
      title: 'Design berth planning screen',
      stage: 'now',
      position: 0,
    },
    {
      ...base,
      id: items.interview,
      laneId: lanes.priya,
      phaseId: q1,
      title: 'Interview support team',
      stage: 'now',
      position: 0,
    },
  ]);

  const time = makeClock();
  const internalErrors: unknown[] = [];
  const ctx: ActionContext = {
    db: t.db,
    clock: time.clock,
    onInternalError: (err) => internalErrors.push(err),
  };
  return {
    t,
    ctx,
    time,
    internalErrors,
    orgId,
    actors: { ana, kenji, amara, priya, agent },
    projects: { harbor, internal },
    phases: { p1, p2, q1 },
    lanes,
    items,
  };
}

/** Every row of the tables an action can write, in a stable order. */
export async function snapshot(f: Fixture): Promise<unknown> {
  const db = f.t.db;
  return {
    items: await db.select().from(item).orderBy(asc(item.id)),
    lanes: await db.select().from(lane).orderBy(asc(lane.id)),
    events: await db.select().from(event).orderBy(asc(event.seq)),
  };
}

// DB-free on purpose: importers register this too, and a PGlite cold start per importing file
// slows the whole suite. The seeded DB itself is checked by every test that uses it.
describe('T-004 test clock', () => {
  it('is frozen until advanced and counts reads', () => {
    const c = makeClock();
    expect(c.clock()).toEqual(T0);
    c.advance(1000);
    expect(c.clock().getTime()).toBe(T0.getTime() + 1000);
    expect(c.reads()).toBe(2);
  });
});
