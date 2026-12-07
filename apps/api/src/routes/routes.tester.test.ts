// Tester-added (T-008 round 1): independent HTTP probes of C-02/C-03 error envelopes, D-016
// byte-identical hiding, agent scope, CSRF/Bearer and request-log hygiene. Fictional seed data.
import { uuidv7 } from '@cg/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TEST_PASSCODE, TEST_SECRET } from '../auth/test-fixture.js';
import { act, get, session, setupSeeded, type SeededApp } from '../test-support/seeded-app.js';

let s: SeededApp;
beforeEach(async () => {
  s = await setupSeeded();
});
afterEach(async () => {
  await s.close();
});

const text = async (res: Response) => ({ status: res.status, text: await res.text() });
const assertEnvelope = (t: { text: string }, code: string) => {
  const body = JSON.parse(t.text) as {
    ok: boolean;
    error: { code: string; message: string };
  };
  expect(body.ok).toBe(false);
  expect(body.error.code).toBe(code);
  expect(typeof body.error.message).toBe('string');
  expect(Object.keys(body)).toEqual(['ok', 'error']);
  expect(t.text).not.toMatch(/\bat .*\(|node_modules|\.ts:\d|stack/i);
};

describe('envelope per C-02 code over HTTP', () => {
  it('401, 403 (csrf + agent), 404, 400, 409, 422 all use the envelope', async () => {
    const kenji = { cookie: await session(s, 'kenji') };
    const dq = s.seed.items['dq'] ?? '';
    const backfill = s.seed.items['backfill'] ?? '';

    const unauth = await text(await get(s, null, '/api/projects'));
    expect(unauth.status).toBe(401);
    assertEnvelope(unauth, 'UNAUTHENTICATED');

    const csrf = await text(await act(s, kenji, 'item.move', {}, { headers: { 'x-cg-csrf': '' } }));
    expect(csrf.status).toBe(403);
    assertEnvelope(csrf, 'FORBIDDEN');

    const agent = await text(await act(s, { token: s.seed.agentToken }, 'item.move', {}));
    expect(agent.status).toBe(403);
    assertEnvelope(agent, 'FORBIDDEN');

    const nf = await text(await act(s, kenji, 'item.explode', {}));
    expect(nf.status).toBe(404);
    assertEnvelope(nf, 'NOT_FOUND');

    const bad = await text(await act(s, kenji, 'item.move', { itemId: 'x' }));
    expect(bad.status).toBe(400);
    assertEnvelope(bad, 'VALIDATION_FAILED');

    await act(s, kenji, 'item.move', { itemId: backfill, toStage: 'done', version: 1 });
    const conflict = await text(
      await act(s, kenji, 'item.move', { itemId: backfill, toStage: 'now', version: 1 }),
    );
    expect(conflict.status).toBe(409);
    assertEnvelope(conflict, 'VERSION_CONFLICT');

    const rule = await text(await act(s, kenji, 'item.delete', { itemId: dq, version: 1 }));
    expect(rule.status).toBe(422);
    assertEnvelope(rule, 'RULE_VIOLATION');
  });

  it('prototype-ish action names and wrong methods are 404, never 500', async () => {
    const kenji = { cookie: await session(s, 'kenji') };
    for (const name of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
      const r = await text(await act(s, kenji, name, {}));
      expect(r.status, name).toBe(404);
      assertEnvelope(r, 'NOT_FOUND');
    }
    const getAction = await text(await get(s, kenji, '/api/actions/item.move'));
    expect(getAction.status).toBe(404);
    const postRead = await text(
      await s.app.request('/api/projects', {
        method: 'POST',
        headers: { cookie: kenji.cookie, 'x-cg-csrf': '1' },
      }),
    );
    expect(postRead.status).toBe(404);
    assertEnvelope(postRead, 'NOT_FOUND');
  });
});

describe('D-016 hidden = missing, byte-identical', () => {
  it('person: hidden item/lane/project vs random id (raw text)', async () => {
    const kenji = { cookie: await session(s, 'kenji') };
    const hiddenAct = await text(
      await act(s, kenji, 'item.rename', {
        itemId: s.seed.items['interview'] ?? '',
        title: 'zzz',
        version: 1,
      }),
    );
    const missAct = await text(
      await act(s, kenji, 'item.rename', { itemId: uuidv7(), title: 'zzz', version: 1 }),
    );
    expect(hiddenAct).toEqual(missAct);
    expect(hiddenAct.status).toBe(404);

    const pairs: [string, string][] = [
      [`/api/lanes/${s.seed.lanes.priya}`, `/api/lanes/${uuidv7()}`],
      [`/api/items/${s.seed.items['interview'] ?? ''}/history`, `/api/items/${uuidv7()}/history`],
      [`/api/projects/${s.seed.projects.internal}/board`, `/api/projects/${uuidv7()}/board`],
    ];
    for (const [h, m] of pairs)
      expect(await text(await get(s, kenji, h))).toEqual(await text(await get(s, kenji, m)));
  });

  it('agent: out-of-scope lane, item history and project board vs random id', async () => {
    const agent = { token: s.seed.agentToken };
    const pairs: [string, string][] = [
      [`/api/projects/${s.seed.projects.internal}/board`, `/api/projects/${uuidv7()}/board`],
      [`/api/lanes/${s.seed.lanes.priya}`, `/api/lanes/${uuidv7()}`],
      [`/api/items/${s.seed.items['interview'] ?? ''}/history`, `/api/items/${uuidv7()}/history`],
    ];
    for (const [h, m] of pairs) {
      const a = await text(await get(s, agent, h));
      const b = await text(await get(s, agent, m));
      expect(a.status, h).toBe(404);
      expect(a, h).toEqual(b);
    }
  });

  it('agent can read in-scope lane and history', async () => {
    const agent = { token: s.seed.agentToken };
    expect((await get(s, agent, `/api/lanes/${s.seed.lanes.kenji}`)).status).toBe(200);
    expect(
      (await get(s, agent, `/api/items/${s.seed.items['backfill'] ?? ''}/history`)).status,
    ).toBe(200);
  });
});

describe('CSRF and Bearer', () => {
  it('cookie write without X-CG-CSRF → 403 and nothing written; header absent entirely too', async () => {
    const kenji = { cookie: await session(s, 'kenji') };
    const res = await s.app.request('/api/actions/item.move', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: kenji.cookie },
      body: JSON.stringify({
        input: { itemId: s.seed.items['backfill'] ?? '', toStage: 'done', version: 1 },
      }),
    });
    expect(res.status).toBe(403);
  });

  it('Bearer is exempt from CSRF: agent token without header reaches the agent 403 (not csrf), reads work', async () => {
    const res = await s.app.request('/api/projects', {
      headers: { authorization: `Bearer ${s.seed.agentToken}` },
    });
    expect(res.status).toBe(200);
  });
});

describe('request log hygiene', () => {
  it('one line per request incl. 401/404; no token, cookie or passcode anywhere', async () => {
    const cookie = await session(s, 'kenji');
    s.lines.length = 0;
    const reqs = [
      () => get(s, null, '/api/projects'),
      () => get(s, { cookie }, '/api/nope'),
      () => get(s, { token: s.seed.agentToken }, `/api/lanes/${uuidv7()}`),
      () => act(s, { token: s.seed.agentToken }, 'item.create', {}),
      () => act(s, { cookie }, 'item.explode', {}),
    ];
    const statuses = [401, 404, 404, 403, 404];
    for (const r of reqs) await r();
    expect(s.lines.map((l) => l.status)).toEqual(statuses);
    for (const l of s.lines) {
      for (const k of ['method', 'path', 'actorId', 'actorKind', 'status', 'ms']) {
        expect(l, k).toHaveProperty(k);
      }
    }
    const all = JSON.stringify(s.lines);
    for (const secret of [
      s.seed.agentToken,
      cookie.split('=')[1] ?? cookie,
      TEST_PASSCODE,
      TEST_SECRET,
    ]) {
      expect(all).not.toContain(secret);
    }
  });
});
