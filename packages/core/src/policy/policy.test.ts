// AC2, US-06, GC-05: owner-only writes, agents always FORBIDDEN, hidden objects NOT_FOUND,
// and the state-dependent order NOT_FOUND → FORBIDDEN → RULE → VERSION (no probing).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setupFixture, snapshot, type Fixture } from '../actions/actions.fixture.test.js';
import { runAction } from '../actions/run-action.js';
import { uuidv7 } from '../ids.js';
import { canWriteLane } from './write-policy.js';

let f: Fixture;
beforeEach(async () => {
  f = await setupFixture();
});
afterEach(async () => {
  await f.t.close();
});

function code(r: { ok: boolean; error?: { code: string } }): string {
  return r.ok ? 'OK' : (r.error?.code ?? '?');
}

describe('agents can never write', () => {
  const validInputs = (fx: Fixture): Array<[string, unknown]> => [
    [
      'item.create',
      { laneId: fx.lanes.ana, phaseId: fx.phases.p1, title: 'Agent item', stage: 'next' },
    ],
    ['item.rename', { itemId: fx.items.backfill, title: 'x', version: 1 }],
    ['item.move', { itemId: fx.items.backfill, toStage: 'done', version: 1 }],
    ['item.delete', { itemId: fx.items.backfill, version: 1 }],
  ];

  it('FORBIDDEN for every action, valid or invalid input, and unknown names (m1)', async () => {
    const before = await snapshot(f);
    for (const [name, input] of validInputs(f)) {
      expect(code(await runAction(f.ctx, f.actors.agent, name, input))).toBe('FORBIDDEN');
      expect(code(await runAction(f.ctx, f.actors.agent, name, { junk: true }))).toBe('FORBIDDEN');
    }
    expect(code(await runAction(f.ctx, f.actors.agent, 'item.explode', {}))).toBe('FORBIDDEN');
    expect(await snapshot(f)).toEqual(before);
  });

  it('a forged person-shaped actor for an agent row is FORBIDDEN', async () => {
    const forged = { ...f.actors.agent, kind: 'person' as const, ownerActorId: null };
    const r = await runAction(f.ctx, forged, 'item.rename', {
      itemId: f.items.backfill,
      title: 'x',
      version: 1,
    });
    expect(code(r)).toBe('FORBIDDEN');
  });

  it('an actor from another org, or unknown to the DB, is FORBIDDEN', async () => {
    const input = { itemId: f.items.backfill, title: 'x', version: 1 };
    const otherOrg = { ...f.actors.kenji, orgId: uuidv7() };
    expect(code(await runAction(f.ctx, otherOrg, 'item.rename', input))).toBe('FORBIDDEN');
    const ghost = { ...f.actors.kenji, id: uuidv7() };
    expect(code(await runAction(f.ctx, ghost, 'item.rename', input))).toBe('FORBIDDEN');
  });
});

describe('owner-only writes (US-06)', () => {
  it('Kenji cannot rename, move or delete Amara’s item', async () => {
    const before = await snapshot(f);
    const id = f.items.berthScreen;
    const kenji = f.actors.kenji;
    expect(
      code(await runAction(f.ctx, kenji, 'item.rename', { itemId: id, title: 'x', version: 1 })),
    ).toBe('FORBIDDEN');
    expect(
      code(await runAction(f.ctx, kenji, 'item.move', { itemId: id, toStage: 'done', version: 1 })),
    ).toBe('FORBIDDEN');
    expect(code(await runAction(f.ctx, kenji, 'item.delete', { itemId: id, version: 1 }))).toBe(
      'FORBIDDEN',
    );
    expect(await snapshot(f)).toEqual(before);
  });

  it('Kenji cannot create in Amara’s lane', async () => {
    const r = await runAction(f.ctx, f.actors.kenji, 'item.create', {
      laneId: f.lanes.amara,
      phaseId: f.phases.p2,
      title: 'Sneaky',
      stage: 'next',
    });
    expect(code(r)).toBe('FORBIDDEN');
  });

  it('a lead (Ana) gets no extra write rights', async () => {
    const r = await runAction(f.ctx, f.actors.ana, 'item.move', {
      itemId: f.items.berthScreen,
      toStage: 'done',
      version: 1,
    });
    expect(code(r)).toBe('FORBIDDEN');
  });

  it('canWriteLane is owner-only', () => {
    expect(canWriteLane(f.actors.kenji, { actorId: f.actors.kenji.id })).toBe(true);
    expect(canWriteLane(f.actors.ana, { actorId: f.actors.kenji.id })).toBe(false);
  });
});

describe('hidden or missing objects are NOT_FOUND with one message', () => {
  it('a non-member gets the same response for a hidden item and a random id', async () => {
    const kenji = f.actors.kenji;
    const hidden = await runAction(f.ctx, kenji, 'item.move', {
      itemId: f.items.interview,
      toStage: 'done',
      version: 1,
    });
    const missing = await runAction(f.ctx, kenji, 'item.move', {
      itemId: uuidv7(),
      toStage: 'done',
      version: 1,
    });
    expect(hidden).toEqual({ ok: false, error: { code: 'NOT_FOUND', message: 'Not found' } });
    expect(missing).toEqual(hidden);
  });

  it('create in a hidden lane is NOT_FOUND, like a random lane id', async () => {
    const input = (laneId: string) => ({ laneId, phaseId: f.phases.q1, title: 'x', stage: 'next' });
    const hidden = await runAction(f.ctx, f.actors.kenji, 'item.create', input(f.lanes.priya));
    const missing = await runAction(f.ctx, f.actors.kenji, 'item.create', input(uuidv7()));
    expect(code(hidden)).toBe('NOT_FOUND');
    expect(missing).toEqual(hidden);
  });
});

describe('a non-owner cannot probe rules or versions', () => {
  it('delete of a done item by a non-owner is FORBIDDEN, not RULE_VIOLATION', async () => {
    const r = await runAction(f.ctx, f.actors.amara, 'item.delete', {
      itemId: f.items.dqChecks,
      version: 1,
    });
    expect(code(r)).toBe('FORBIDDEN');
  });

  it('a stale version from a non-owner is FORBIDDEN, not VERSION_CONFLICT', async () => {
    const r = await runAction(f.ctx, f.actors.amara, 'item.move', {
      itemId: f.items.backfill,
      toStage: 'done',
      version: 7,
    });
    expect(code(r)).toBe('FORBIDDEN');
  });
});
