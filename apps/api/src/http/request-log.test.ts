// T-008 AC4: one structured line per request, with no secrets, titles or error messages.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { signIn, TEST_PASSCODE, TEST_SECRET, testConfig } from '../auth/test-fixture.js';
import { act, get, session, setupSeeded, type SeededApp } from '../test-support/seeded-app.js';

let s: SeededApp;
beforeEach(async () => {
  s = await setupSeeded();
});
afterEach(async () => {
  await s.close();
});

const KEYS = ['actorId', 'actorKind', 'method', 'ms', 'path', 'status'];

describe('request log', () => {
  it('logs one line per request with only the allowed fields, and no secrets', async () => {
    const title = 'Confidential berth tariff review';
    const board = `/api/projects/${s.seed.projects.harbor}/board`;
    s.app.get('/api/boom', () => {
      throw new Error(`exploded with ${title}`);
    });

    await signIn(s.app, { actorId: s.seed.actors.ana.id, passcode: 'wrong-passcode-xyz' });
    const cookie = await session(s, 'kenji');
    s.lines.length = 0;

    // Thunks: run one at a time so line order matches step order.
    const steps: [() => Promise<Response>, number][] = [
      [() => get(s, { cookie }, `${board}?phaseId=${s.seed.phases.p1}`), 200],
      [() => get(s, { token: s.seed.agentToken }, '/api/projects'), 200],
      [() => get(s, { token: 'cg_bogus_token' }, '/api/projects'), 401],
      [
        () =>
          act(s, { cookie }, 'item.create', {
            laneId: s.seed.lanes.kenji,
            phaseId: s.seed.phases.p2,
            title,
            stage: 'next',
          }),
        200,
      ],
      [() => act(s, { token: s.seed.agentToken }, 'item.move', {}), 403],
      [() => get(s, { cookie }, '/api/nope'), 404],
      [() => get(s, null, '/api/health'), 200],
      [() => get(s, { cookie }, '/api/boom'), 500],
    ];
    for (const [run, status] of steps) expect((await run()).status).toBe(status);

    expect(s.lines.map((l) => l.status)).toEqual(steps.map(([, st]) => st));
    for (const l of s.lines) {
      expect(
        Object.keys(l)
          .filter((k) => KEYS.includes(k))
          .sort(),
      ).toEqual(KEYS);
      expect(l.ms).toBeGreaterThanOrEqual(0);
    }
    const [read, agentRead, badToken, , agentWrite, , health, boom] = s.lines;
    expect(read).toMatchObject({
      method: 'GET',
      path: board,
      actorId: s.seed.actors.kenji.id,
      actorKind: 'person',
    });
    expect(agentRead).toMatchObject({ actorId: s.seed.actors.agent.id, actorKind: 'agent' });
    expect(agentWrite).toMatchObject({ actorKind: 'agent', status: 403 });
    expect(badToken).toMatchObject({ actorId: null, actorKind: null });
    expect(badToken?.authFailure).toBeTypeOf('string');
    expect(health).toMatchObject({ path: '/api/health', actorId: null });
    expect(boom).toMatchObject({ status: 500, errorName: 'Error' });

    const all = JSON.stringify(s.lines);
    const cookieValue = cookie.split('=')[1] ?? cookie;
    for (const secret of [
      TEST_PASSCODE,
      'wrong-passcode-xyz',
      s.seed.agentToken,
      'cg_bogus_token',
      cookieValue,
      TEST_SECRET,
      title,
      'exploded',
      'phaseId',
    ]) {
      expect(all).not.toContain(secret);
    }
  });

  it('logs the sign-in routes too, and a throwing sink never changes the response', async () => {
    await signIn(s.app, { actorId: s.seed.actors.ana.id, passcode: 'nope' });
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0]).toMatchObject({ method: 'POST', path: '/api/session', status: 401 });
    expect(s.lines[0]?.authFailure).toBeUndefined();

    const throwing = createApp({
      db: s.h.db,
      config: testConfig(),
      log: () => {
        throw new Error('sink down');
      },
    });
    const res = await throwing.request('/api/health');
    expect(res.status).toBe(200);
  });
});
