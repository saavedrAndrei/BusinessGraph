// T-008 AC1/AC3 for the C-03 read routes over the seeded C-07 world (fictional data).
// GC-10 and the API part of GC-13.
import { uuidv7 } from '@cg/core';
import {
  BoardSchema,
  ItemHistorySchema,
  LaneViewSchema,
  ProjectListSchema,
} from '@cg/core/queries';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { signIn } from '../auth/test-fixture.js';
import { get, session, setupSeeded, type SeededApp } from '../test-support/seeded-app.js';

let s: SeededApp;
beforeEach(async () => {
  s = await setupSeeded();
});
afterEach(async () => {
  await s.close();
});

const json = async (res: Response) => ({ status: res.status, body: await res.json() });

describe('GC-10 agent read scope (HTTP)', () => {
  it('the Status Agent lists only Harbor Ops Rollout; Internal Tools board = missing', async () => {
    const agent = { token: s.seed.agentToken };
    const list = await get(s, agent, '/api/projects');
    expect(list.status).toBe(200);
    const { projects } = ProjectListSchema.parse(await list.json());
    expect(projects.map((p) => p.name)).toEqual(['Harbor Ops Rollout']);

    const hidden = await json(
      await get(s, agent, `/api/projects/${s.seed.projects.internal}/board`),
    );
    const missing = await json(await get(s, agent, `/api/projects/${uuidv7()}/board`));
    expect(hidden.status).toBe(404);
    expect(hidden).toEqual(missing);

    const harbor = await get(s, agent, `/api/projects/${s.seed.projects.harbor}/board`);
    expect(harbor.status).toBe(200);
  });
});

describe('GC-13 board requires sign-in (API part)', () => {
  it('no cookie → 401; wrong passcode → 401 and no cookie; sign in → 200; sign out → 401', async () => {
    const path = `/api/projects/${s.seed.projects.harbor}/board`;
    expect((await get(s, null, path)).status).toBe(401);

    const wrong = await signIn(s.app, { actorId: s.seed.actors.ana.id, passcode: 'not-it' });
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get('set-cookie')).toBeNull();

    const cookie = await session(s, 'ana');
    const board = await get(s, { cookie }, path);
    expect(board.status).toBe(200);
    BoardSchema.parse(await board.json());

    const out = await s.app.request('/api/session', {
      method: 'DELETE',
      headers: { 'x-cg-csrf': '1', cookie },
    });
    expect(out.status).toBe(204);
    const cleared = (out.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    expect((await get(s, { cookie: cleared }, path)).status).toBe(401);
  });
});

describe('read routes', () => {
  it('board phase filter keeps all lanes; a bad phaseId → 400', async () => {
    const ana = { cookie: await session(s, 'ana') };
    const base = `/api/projects/${s.seed.projects.harbor}/board`;
    const all = BoardSchema.parse(await (await get(s, ana, base)).json());
    const p2 = BoardSchema.parse(
      await (await get(s, ana, `${base}?phaseId=${s.seed.phases.p2}`)).json(),
    );
    expect(p2.lanes).toHaveLength(all.lanes.length);
    const empty = await get(s, ana, `${base}?phaseId=`);
    expect(empty.status).toBe(200);
    const bad = await json(await get(s, ana, `${base}?phaseId=nope`));
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({ ok: false, error: { code: 'VALIDATION_FAILED' } });
  });

  it('lane and history shapes match C-03; hidden = missing on every id route', async () => {
    const kenji = { cookie: await session(s, 'kenji') };
    const lane = await get(s, kenji, `/api/lanes/${s.seed.lanes.kenji}`);
    expect(lane.status).toBe(200);
    LaneViewSchema.parse(await lane.json());
    const hist = await get(s, kenji, `/api/items/${s.seed.items['dq'] ?? ''}/history`);
    expect(hist.status).toBe(200);
    ItemHistorySchema.parse(await hist.json());

    const pairs: [string, string][] = [
      [`/api/projects/${s.seed.projects.internal}/board`, `/api/projects/${uuidv7()}/board`],
      [`/api/lanes/${s.seed.lanes.priya}`, `/api/lanes/${uuidv7()}`],
      [`/api/items/${s.seed.items['interview'] ?? ''}/history`, `/api/items/${uuidv7()}/history`],
      [`/api/lanes/${s.seed.lanes.priya}`, '/api/lanes/not-a-uuid'],
    ];
    for (const [hiddenPath, missingPath] of pairs) {
      const hidden = await json(await get(s, kenji, hiddenPath));
      expect(hidden.status, hiddenPath).toBe(404);
      expect(hidden).toEqual(await json(await get(s, kenji, missingPath)));
    }
  });

  it('a deleted item’s history is still readable', async () => {
    const kenji = { cookie: await session(s, 'kenji') };
    const id = s.seed.items['shipmentsApi'] ?? '';
    const del = await s.app.request('/api/actions/item.delete', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-cg-csrf': '1', cookie: kenji.cookie },
      body: JSON.stringify({ input: { itemId: id, version: 1 } }),
    });
    expect(del.status).toBe(200);
    const hist = await get(s, kenji, `/api/items/${id}/history`);
    expect(hist.status).toBe(200);
    const parsed = ItemHistorySchema.parse(await hist.json());
    expect(parsed.events.map((e) => e.action)).toContain('item.delete');
  });

  it('an unmatched authenticated path → 404; unauthenticated → 401 (default-deny)', async () => {
    const ana = { cookie: await session(s, 'ana') };
    expect(await json(await get(s, ana, '/api/nope'))).toEqual({
      status: 404,
      body: { ok: false, error: { code: 'NOT_FOUND', message: 'Not found' } },
    });
    expect((await get(s, null, '/api/nope')).status).toBe(401);
  });
});
