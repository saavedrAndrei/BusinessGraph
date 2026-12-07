// Tester-added (T-007 round 1): behaviour checks for gaps in the implementer's tests.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runAction } from '../actions/run-action.js';
import type { Item } from '../ontology/types.js';
import { ago, DAY, type QueryFixture, setupQueryFixture } from './queries.fixture.test.js';
import { getBoard } from './queries.js';

let f: QueryFixture;
beforeAll(async () => {
  f = await setupQueryFixture();
});
afterAll(async () => {
  await f.t.close();
});

describe('board at the freshness boundary (through the real query)', () => {
  it("Lucas's lane is fresh at exactly 3 days, stale 1 ms later", async () => {
    const lucasAt = ago(5).getTime();
    const at = async (nowMs: number) => {
      const r = await getBoard(
        { ...f.q, clock: () => new Date(nowMs) },
        f.actors.ana,
        f.projects.harbor,
      );
      if (!r.ok) throw new Error('board failed');
      return r.result.lanes.find((l) => l.actor.id === f.actors.lucas.id)?.freshness;
    };
    expect(await at(lucasAt + 3 * DAY)).toBe('fresh');
    expect(await at(lucasAt + 3 * DAY + 1)).toBe('stale');
  });
});

describe('item order follows position, not insertion or title', () => {
  it('items added to a stage appear in position order; titles chosen to disagree with it', async () => {
    const amara = f.actors.amara;
    const created: Item[] = [];
    for (const title of ['Zulu task', 'Alpha task', 'Mike task']) {
      f.setNow(ago(0));
      const r = await runAction(f.ctx, amara, 'item.create', {
        laneId: f.lanes.amara,
        phaseId: f.phases.p2,
        title,
        stage: 'next',
      });
      if (!r.ok) throw new Error('create failed');
      created.push(r.result.item);
    }
    const r = await getBoard(f.q, f.actors.ana, f.projects.harbor);
    if (!r.ok) throw new Error('board failed');
    const next = r.result.lanes.find((l) => l.actor.id === f.actors.amara.id)?.items.next ?? [];
    const positions = next.map((i) => i.position);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(new Set(positions).size).toBe(positions.length);
    const tail = next.slice(-3).map((i) => i.title);
    expect(tail).toEqual(['Zulu task', 'Alpha task', 'Mike task']);
  });
});
