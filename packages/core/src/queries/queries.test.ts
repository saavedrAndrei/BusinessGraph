import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deriveDoneAt, deriveDoneAtMany } from '../actions/done-at.js';
import { runAction } from '../actions/run-action.js';
import { item as itemTable } from '../db/schema.js';
import { uuidv7 } from '../ids.js';
import type { Actor } from '../ontology/types.js';
import {
  ago,
  DAY,
  DEMO_NOW,
  type QueryFixture,
  setupQueryFixture,
} from './queries.fixture.test.js';
import { freshnessOf, STALE_AFTER_DAYS } from './freshness.js';
import { getBoard, getItemHistory, getLane, listProjects } from './queries.js';
import { BoardSchema, ItemHistorySchema, LaneViewSchema, ProjectListSchema } from './shapes.js';

let f: QueryFixture;
beforeAll(async () => {
  f = await setupQueryFixture();
});
afterAll(async () => {
  await f.t.close();
});

const NOT_FOUND = { ok: false, error: { code: 'NOT_FOUND', message: 'Not found' } };

function unwrap<T>(r: { ok: true; result: T } | { ok: false; error: unknown }): T {
  if (!r.ok) throw new Error(`query failed: ${JSON.stringify(r.error)}`);
  return r.result;
}

async function board(who: Actor, projectId: string, phaseId?: string) {
  return unwrap(await getBoard(f.q, who, projectId, phaseId === undefined ? {} : { phaseId }));
}

const titles = (xs: { title: string }[]) => xs.map((x) => x.title);

describe('freshness (US-07): stale iff strictly more than STALE_AFTER_DAYS before now', () => {
  it('defaults to 3 days', () => {
    expect(STALE_AFTER_DAYS).toBe(3);
  });
  it('exactly 3 days old is fresh; 3 days + 1 ms is stale', () => {
    const now = DEMO_NOW;
    expect(freshnessOf(new Date(now.getTime() - 3 * DAY), now, 3)).toBe('fresh');
    expect(freshnessOf(new Date(now.getTime() - 3 * DAY - 1), now, 3)).toBe('stale');
    expect(freshnessOf(now, now, 3)).toBe('fresh');
    expect(freshnessOf(new Date(now.getTime() + DAY), now, 3)).toBe('fresh');
  });
  it('honours a custom staleAfterDays on the board', async () => {
    const b = unwrap(
      await getBoard({ ...f.q, staleAfterDays: 0.5 }, f.actors.ana, f.projects.harbor),
    );
    expect(b.staleAfterDays).toBe(0.5);
    const kenji = b.lanes.find((l) => l.actor.id === f.actors.kenji.id);
    const ana = b.lanes.find((l) => l.actor.id === f.actors.ana.id);
    expect(kenji?.freshness).toBe('fresh');
    expect(ana?.freshness).toBe('stale');
  });
});

describe('getBoard', () => {
  it('returns exactly the C-03 Board shape (strict parse; no counts or scores)', async () => {
    const b = await board(f.actors.ana, f.projects.harbor);
    expect(() => BoardSchema.parse(b)).not.toThrow();
    expect(Object.keys(b).sort()).toEqual(
      ['generatedAt', 'lanes', 'phases', 'project', 'staleAfterDays'].sort(),
    );
    for (const l of b.lanes) {
      expect(Object.keys(l).sort()).toEqual(['actor', 'freshness', 'items', 'lane']);
      expect(Object.keys(l.items).sort()).toEqual(['done', 'next', 'now']);
    }
  });

  it('every member lane ordered by displayName; phases by ordinal; generatedAt from the clock', async () => {
    const b = await board(f.actors.ana, f.projects.harbor);
    expect(b.lanes.map((l) => l.actor.displayName)).toEqual([
      'Amara Okafor',
      'Ana Ríos',
      'Kenji Sato',
      'Lucas Weber',
    ]);
    expect(b.phases.map((p) => p.ordinal)).toEqual([1, 2]);
    expect(b.phases.map((p) => p.name)).toEqual(['Data foundation', 'Operator app']);
    expect(b.generatedAt).toBe(DEMO_NOW.toISOString());
    expect(b.staleAfterDays).toBe(3);
    expect(b.project).toEqual({
      id: f.projects.harbor,
      orgId: f.orgId,
      name: 'Harbor Ops Rollout',
    });
  });

  it('GC-01: Phase 1 filter → Kenji Done is Ingest (−5 d) then Build data quality checks (−2 d)', async () => {
    const b = await board(f.actors.ana, f.projects.harbor, f.phases.p1);
    const kenji = b.lanes.find((l) => l.actor.id === f.actors.kenji.id);
    expect(kenji?.items.done.map((i) => [i.title, i.doneAt])).toEqual([
      ['Ingest shipment feed', ago(5).toISOString()],
      // renamed at −1 d after being done: doneAt stays at the move into done
      ['Build data quality checks', ago(2).toISOString()],
    ]);
  });

  it('GC-02: everyone’s Now (all phases)', async () => {
    const b = await board(f.actors.ana, f.projects.harbor);
    expect(b.lanes.map((l) => [l.actor.displayName, titles(l.items.now)])).toEqual([
      ['Amara Okafor', ['Design berth planning screen']],
      ['Ana Ríos', ['Draft Phase 2 plan with customer']],
      ['Kenji Sato', ['Backfill 2025 shipments']],
      ['Lucas Weber', ['Fix time zone bug in arrival times']],
    ]);
  });

  it('GC-03: Phase 2 filter keeps every lane; Lucas Next is empty', async () => {
    const b = await board(f.actors.ana, f.projects.harbor, f.phases.p2);
    expect(b.lanes.map((l) => [l.actor.displayName, titles(l.items.next)])).toEqual([
      ['Amara Okafor', ['Usability test with two operators']],
      ['Ana Ríos', ['Run Phase 2 kickoff']],
      ['Kenji Sato', ['Expose shipments API for operator app']],
      ['Lucas Weber', []],
    ]);
    for (const l of b.lanes) {
      for (const it of [...l.items.done, ...l.items.now, ...l.items.next]) {
        expect(it.phaseId).toBe(f.phases.p2);
      }
    }
    // Lucas has no Phase 2 items at all but his lane stays.
    const lucas = b.lanes.find((l) => l.actor.id === f.actors.lucas.id);
    expect(lucas?.items).toEqual({ done: [], now: [], next: [] });
  });

  it('GC-08: only Lucas is stale; his Next is empty', async () => {
    const b = await board(f.actors.ana, f.projects.harbor);
    expect(b.lanes.map((l) => [l.actor.displayName, l.freshness])).toEqual([
      ['Amara Okafor', 'fresh'],
      ['Ana Ríos', 'fresh'],
      ['Kenji Sato', 'fresh'],
      ['Lucas Weber', 'stale'],
    ]);
    const lucas = b.lanes.find((l) => l.actor.id === f.actors.lucas.id);
    expect(lucas?.lane.lastUpdatedAt).toBe(ago(5).toISOString());
    expect(lucas?.items.next).toEqual([]);
  });

  it('items are ordered by position within each stage; doneAt null outside done', async () => {
    const b = await board(f.actors.ana, f.projects.harbor);
    for (const l of b.lanes) {
      for (const stage of ['done', 'now', 'next'] as const) {
        const ps = l.items[stage].map((i) => i.position);
        expect(ps).toEqual([...ps].sort((a, c) => a - c));
        for (const i of l.items[stage]) {
          expect(i.stage).toBe(stage);
          expect(i.laneId).toBe(l.lane.id);
          if (stage !== 'done') expect(i.doneAt).toBeNull();
          else expect(i.doneAt).not.toBeNull();
        }
      }
    }
  });

  it('an unknown phaseId keeps every lane with no items', async () => {
    const b = await board(f.actors.ana, f.projects.harbor, f.phases.q1);
    expect(b.lanes).toHaveLength(4);
    for (const l of b.lanes) expect(l.items).toEqual({ done: [], now: [], next: [] });
  });

  it('a malformed phaseId is VALIDATION_FAILED', async () => {
    const r = await getBoard(f.q, f.actors.ana, f.projects.harbor, { phaseId: 'not-a-uuid' });
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
  });
});

describe('read policy (D-016)', () => {
  it('GC-10: the agent lists only Harbor; Internal Tools board is NOT_FOUND like a random id', async () => {
    const list = unwrap(await listProjects(f.q, f.actors.agent));
    expect(() => ProjectListSchema.parse(list)).not.toThrow();
    expect(list.projects.map((p) => p.name)).toEqual(['Harbor Ops Rollout']);
    expect(await getBoard(f.q, f.actors.agent, f.projects.internal)).toEqual(NOT_FOUND);
    expect(await getBoard(f.q, f.actors.agent, uuidv7())).toEqual(NOT_FOUND);
  });

  it('the agent sees exactly what its owner sees', async () => {
    const asAna = await board(f.actors.ana, f.projects.harbor);
    const asAgent = await board(f.actors.agent, f.projects.harbor);
    expect(asAgent).toEqual(asAna);
    expect(await listProjects(f.q, f.actors.agent)).toEqual(await listProjects(f.q, f.actors.ana));
  });

  it('a non-member gets NOT_FOUND for board, lane and history, same as missing ids', async () => {
    const priya = f.actors.priya;
    expect(await getBoard(f.q, priya, f.projects.harbor)).toEqual(NOT_FOUND);
    expect(await getLane(f.q, priya, f.lanes.kenji)).toEqual(NOT_FOUND);
    expect(await getLane(f.q, priya, uuidv7())).toEqual(NOT_FOUND);
    expect(await getItemHistory(f.q, priya, f.items['Backfill 2025 shipments'] ?? '')).toEqual(
      NOT_FOUND,
    );
    expect(await getItemHistory(f.q, priya, uuidv7())).toEqual(NOT_FOUND);
    expect(unwrap(await listProjects(f.q, priya)).projects.map((p) => p.name)).toEqual([
      'Internal Tools',
    ]);
  });

  it('malformed ids are NOT_FOUND, not errors', async () => {
    expect(await getBoard(f.q, f.actors.ana, 'nope')).toEqual(NOT_FOUND);
    expect(await getLane(f.q, f.actors.ana, "x' OR 1=1 --")).toEqual(NOT_FOUND);
    expect(await getItemHistory(f.q, f.actors.ana, '')).toEqual(NOT_FOUND);
  });

  it('the caller is re-read from the DB: spoofed kind, org or unknown actors see nothing', async () => {
    // An agent object claiming to be a person is still treated as the agent (→ Ana's view).
    const spoofKind: Actor = { ...f.actors.agent, kind: 'person', ownerActorId: null };
    expect(unwrap(await listProjects(f.q, spoofKind)).projects.map((p) => p.name)).toEqual([
      'Harbor Ops Rollout',
    ]);
    // An agent object claiming Priya as owner still resolves to its real owner (Ana).
    const spoofOwner: Actor = { ...f.actors.agent, ownerActorId: f.actors.priya.id };
    expect(await getBoard(f.q, spoofOwner, f.projects.internal)).toEqual(NOT_FOUND);
    const wrongOrg: Actor = { ...f.actors.ana, orgId: uuidv7() };
    expect(await getBoard(f.q, wrongOrg, f.projects.harbor)).toEqual(NOT_FOUND);
    expect(unwrap(await listProjects(f.q, wrongOrg)).projects).toEqual([]);
    const ghost: Actor = { ...f.actors.ana, id: uuidv7() };
    expect(await getBoard(f.q, ghost, f.projects.harbor)).toEqual(NOT_FOUND);
    expect(unwrap(await listProjects(f.q, ghost)).projects).toEqual([]);
  });
});

describe('getLane', () => {
  it('returns the C-03 lane shape for a member', async () => {
    const r = unwrap(await getLane(f.q, f.actors.agent, f.lanes.lucas));
    expect(() => LaneViewSchema.parse(r)).not.toThrow();
    expect(Object.keys(r).sort()).toEqual(['actor', 'freshness', 'items', 'lane']);
    expect(r.actor.displayName).toBe('Lucas Weber');
    expect(r.freshness).toBe('stale');
    expect(titles(r.items.done)).toEqual(['Set up project workspace']);
    expect(r.items.done[0]?.doneAt).toBe(ago(8).toISOString());
    expect(r.items.next).toEqual([]);
  });

  it('matches the same lane on the board', async () => {
    const b = await board(f.actors.ana, f.projects.harbor);
    const fromBoard = b.lanes.find((l) => l.lane.id === f.lanes.kenji);
    expect(unwrap(await getLane(f.q, f.actors.ana, f.lanes.kenji))).toEqual(fromBoard);
  });
});

describe('getItemHistory', () => {
  it('a live item: item + events by seq', async () => {
    const id = f.items['Build data quality checks'] ?? '';
    const r = unwrap(await getItemHistory(f.q, f.actors.ana, id));
    expect(() => ItemHistorySchema.parse(r)).not.toThrow();
    expect(r.item?.title).toBe('Build data quality checks');
    expect(r.item?.doneAt).toBe(ago(2).toISOString());
    expect(r.events.map((e) => e.action)).toEqual(['item.create', 'item.move', 'item.rename']);
    const seqs = r.events.map((e) => e.seq);
    expect(seqs).toEqual([...seqs].sort((a, c) => a - c));
  });

  it('a deleted item: item null, create + delete events by seq (agent too)', async () => {
    for (const who of [f.actors.ana, f.actors.agent, f.actors.kenji]) {
      const r = unwrap(await getItemHistory(f.q, who, f.deletedKenji));
      expect(() => ItemHistorySchema.parse(r)).not.toThrow();
      expect(r.item).toBeNull();
      expect(r.events.map((e) => e.action)).toEqual(['item.create', 'item.delete']);
      expect(r.events[1]?.payload.before?.title).toBe('Spike on vessel feed');
    }
  });

  it('a deleted item in a hidden project is NOT_FOUND, same as a random id', async () => {
    expect(await getItemHistory(f.q, f.actors.ana, f.deletedPriya)).toEqual(NOT_FOUND);
    expect(await getItemHistory(f.q, f.actors.agent, f.deletedPriya)).toEqual(NOT_FOUND);
    expect(unwrap(await getItemHistory(f.q, f.actors.priya, f.deletedPriya)).item).toBeNull();
  });
});

describe('deriveDoneAtMany agrees with deriveDoneAt (one doneAt rule)', () => {
  it('for every item, incl. a renamed done item and one moved out of and back into done', async () => {
    // Move Amara's done item back to now and then to done again: latest move into done wins.
    const id = f.items['Model vessels and berths'] ?? '';
    const r1 = unwrap(await getItemHistory(f.q, f.actors.amara, id));
    const v1 = r1.item?.version ?? 0;
    f.setNow(ago(0));
    const back = await runAction(f.ctx, f.actors.amara, 'item.move', {
      itemId: id,
      toStage: 'now',
      version: v1,
    });
    expect(back.ok).toBe(true);
    const again = await runAction(f.ctx, f.actors.amara, 'item.move', {
      itemId: id,
      toStage: 'done',
      version: v1 + 1,
    });
    expect(again.ok).toBe(true);
    f.setNow(DEMO_NOW);

    const rows = await f.t.db.select({ id: itemTable.id, stage: itemTable.stage }).from(itemTable);
    const many = await deriveDoneAtMany(f.t.db, rows);
    for (const row of rows) {
      expect(many.get(row.id) ?? null).toBe(await deriveDoneAt(f.t.db, row));
    }
    expect(many.get(id)).toBe(ago(0).toISOString());
    expect(many.get(f.items['Build data quality checks'] ?? '')).toBe(ago(2).toISOString());
    // A non-done item never gets a doneAt, even if it was done before.
    expect(await deriveDoneAtMany(f.t.db, [{ id, stage: 'now' }])).toEqual(new Map([[id, null]]));
    expect(await deriveDoneAtMany(f.t.db, [])).toEqual(new Map());
  });
});
