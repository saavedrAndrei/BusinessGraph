// T-008 AC1–3 for POST /api/actions/:name over the seeded C-07 world (fictional data).
// GC-05, GC-06, GC-07 and GC-09 (HTTP part).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7 } from '@cg/core';
import type { Db } from '@cg/core/db';
import {
  act,
  eventCount,
  get,
  itemRow,
  session,
  setupSeeded,
  type SeededApp,
} from '../test-support/seeded-app.js';

let s: SeededApp;
let kenji: { cookie: string };
beforeEach(async () => {
  s = await setupSeeded();
  kenji = { cookie: await session(s, 'kenji') };
});
afterEach(async () => {
  await s.close();
});

describe('GC-05 cross-lane write denied (HTTP)', () => {
  it('Kenji moving Amara’s item and creating in her lane → 403; nothing changes', async () => {
    const berth = s.seed.items['berthScreen'] ?? '';
    const before = await itemRow(s, berth);
    const events = await eventCount(s);
    const move = await act(s, kenji, 'item.move', {
      itemId: berth,
      toStage: 'done',
      version: before.version,
    });
    const create = await act(s, kenji, 'item.create', {
      laneId: s.seed.lanes.amara,
      phaseId: s.seed.phases.p2,
      title: 'Usability test with two operators',
      stage: 'next',
    });
    expect(move.status).toBe(403);
    expect(create.status).toBe(403);
    expect(((await move.json()) as { error: { code: string } }).error.code).toBe('FORBIDDEN');
    expect(await itemRow(s, berth)).toEqual(before);
    expect(await eventCount(s)).toBe(events);
  });
});

describe('GC-06 done items rules (HTTP)', () => {
  it('delete done → 422 rule; move to now → 200; history shows the move', async () => {
    const dq = s.seed.items['dq'] ?? '';
    const { version } = await itemRow(s, dq);
    const del = await act(s, kenji, 'item.delete', { itemId: dq, version });
    expect(del.status).toBe(422);
    expect(await del.json()).toMatchObject({
      ok: false,
      error: { code: 'RULE_VIOLATION', details: { rule: 'done_items_cannot_be_deleted' } },
    });
    expect((await itemRow(s, dq)).stage).toBe('done');

    const move = await act(s, kenji, 'item.move', { itemId: dq, toStage: 'now', version });
    expect(move.status).toBe(200);
    const body = (await move.json()) as { ok: boolean; result: { item: { stage: string } } };
    expect(body.ok).toBe(true);
    expect(body.result.item.stage).toBe('now');

    const hist = await get(s, kenji, `/api/items/${dq}/history`);
    expect(hist.status).toBe(200);
    const { events } = (await hist.json()) as {
      events: { action: string; payload: { after?: { stage?: string } } }[];
    };
    expect(
      events.filter((e) => e.action === 'item.move').map((e) => e.payload.after?.stage),
    ).toEqual(expect.arrayContaining(['done', 'now']));
  });
});

describe('GC-07 version conflict (HTTP)', () => {
  it('a stale version → 409 and only one move event', async () => {
    const backfill = s.seed.items['backfill'] ?? '';
    const { version } = await itemRow(s, backfill);
    const events = await eventCount(s);
    const first = await act(s, kenji, 'item.move', { itemId: backfill, toStage: 'done', version });
    expect(first.status).toBe(200);
    const stale = await act(s, kenji, 'item.move', { itemId: backfill, toStage: 'next', version });
    expect(stale.status).toBe(409);
    expect(((await stale.json()) as { error: { code: string } }).error.code).toBe(
      'VERSION_CONFLICT',
    );
    expect(await eventCount(s)).toBe(events + 1);
    expect((await itemRow(s, backfill)).stage).toBe('done');
  });
});

describe('GC-09 agent token cannot write (HTTP)', () => {
  it('every action, an unknown name, a malformed body and a 17 KiB body → 403', async () => {
    const agent = { token: s.seed.agentToken };
    const backfill = s.seed.items['backfill'] ?? '';
    const events = await eventCount(s);
    const inputs: [string, unknown][] = [
      [
        'item.create',
        { laneId: s.seed.lanes.ana, phaseId: s.seed.phases.p2, title: 'x', stage: 'next' },
      ],
      ['item.rename', { itemId: backfill, title: 'x', version: 1 }],
      ['item.move', { itemId: backfill, toStage: 'done', version: 1 }],
      ['item.delete', { itemId: backfill, version: 1 }],
      ['item.explode', {}],
    ];
    for (const [name, input] of inputs) {
      const res = await act(s, agent, name, input);
      expect(res.status, name).toBe(403);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('FORBIDDEN');
    }
    const malformed = await act(s, agent, 'item.move', null, { body: '{not json' });
    expect(malformed.status).toBe(403);
    const big = await act(s, agent, 'item.move', null, {
      body: JSON.stringify({ input: { pad: 'a'.repeat(17 * 1024) } }),
    });
    expect(big.status).toBe(403);
    expect(await eventCount(s)).toBe(events);
  });
});

describe('request handling', () => {
  const backfillMove = () => ({
    itemId: s.seed.items['backfill'] ?? '',
    toStage: 'done',
    version: 1,
  });

  it('unknown action (person) → 404 NOT_FOUND', async () => {
    const res = await act(s, kenji, 'item.explode', {});
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Unknown action' },
    });
  });

  it('cookie write without the CSRF header → 403', async () => {
    const res = await act(s, kenji, 'item.move', backfillMove(), {
      headers: { 'x-cg-csrf': '' },
    });
    expect(res.status).toBe(403);
  });

  it('no credential → 401', async () => {
    const res = await s.app.request('/api/actions/item.move', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-cg-csrf': '1' },
      body: JSON.stringify({ input: backfillMove() }),
    });
    expect(res.status).toBe(401);
  });

  it('malformed JSON, wrong content-type, missing input, array body, >16 KiB → 400', async () => {
    const cases: { body: string; headers?: Record<string, string>; msg: string }[] = [
      { body: '{not json', msg: 'Invalid request body' },
      {
        body: JSON.stringify({ input: backfillMove() }),
        headers: { 'content-type': 'text/plain' },
        msg: 'Invalid request body',
      },
      { body: JSON.stringify({ nope: 1 }), msg: 'Invalid request body' },
      { body: JSON.stringify([1]), msg: 'Invalid request body' },
      {
        body: JSON.stringify({ input: { pad: 'a'.repeat(17 * 1024) } }),
        msg: 'Request body too large',
      },
    ];
    const events = await eventCount(s);
    for (const c of cases) {
      const res = await act(s, kenji, 'item.move', null, { body: c.body, headers: c.headers });
      expect(res.status, c.msg).toBe(400);
      const body = (await res.json()) as { error: { code: string; message: string } };
      expect(body.error.code).toBe('VALIDATION_FAILED');
      expect(body.error.message).toBe(c.msg);
      expect(JSON.stringify(body)).not.toContain('aaaa');
    }
    expect(await eventCount(s)).toBe(events);
  });

  it('content-type with charset is accepted', async () => {
    const res = await act(s, kenji, 'item.move', backfillMove(), {
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
    expect(res.status).toBe(200);
  });

  it('schema failure → 400 with field details from core', async () => {
    const res = await act(s, kenji, 'item.move', { itemId: 'nope', toStage: 'later', version: 0 });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; details: object } };
    expect(body.error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(body.error.details).sort()).toEqual(['itemId', 'toStage', 'version']);
  });

  it('hidden item and missing item give identical 404 bodies (D-016)', async () => {
    const priyaItem = s.seed.items['interview'] ?? '';
    const hidden = await act(s, kenji, 'item.move', {
      itemId: priyaItem,
      toStage: 'done',
      version: 1,
    });
    const missing = await act(s, kenji, 'item.move', {
      itemId: uuidv7(),
      toStage: 'done',
      version: 1,
    });
    expect(hidden.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(await hidden.json()).toEqual(await missing.json());
  });
});

describe('internal errors', () => {
  it('a throwing transaction → 500 generic body, no message or stack', async () => {
    await s.close();
    const breakTx = (db: Db): Db =>
      new Proxy(db, {
        get(target, prop, receiver) {
          if (prop === 'transaction') {
            return () => Promise.reject(new Error('boom Secret title leaked'));
          }
          return Reflect.get(target, prop, receiver) as unknown;
        },
      });
    s = await setupSeeded({ db: breakTx });
    kenji = { cookie: await session(s, 'kenji') };
    const res = await act(s, kenji, 'item.move', {
      itemId: s.seed.items['backfill'] ?? '',
      toStage: 'done',
      version: 1,
    });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      ok: false,
      error: { code: 'INTERNAL', message: 'Internal error' },
    });
    const line = s.lines.at(-1);
    expect(line).toMatchObject({ status: 500, errorName: 'Error' });
    expect(JSON.stringify(s.lines)).not.toContain('Secret');
  });
});
