// requireAuth + CSRF guard (T-005 AC4, AC5) and the exact public allowlist.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cookiePair, setupAuth, signIn, TEST_PASSCODE, type Fixture } from './test-fixture.js';

let f: Fixture;
let cookie: string;

beforeEach(async () => {
  f = await setupAuth();
  // Probe routes echo the resolved identity (stand-ins for T-008 routes).
  f.app.get('/api/probe', (c) => c.json(c.var.identity));
  f.app.post('/api/probe', (c) => c.json(c.var.identity));
  cookie = cookiePair(await signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.ana }));
});
afterEach(async () => {
  await f.close();
});

const UNAUTH = { ok: false, error: { code: 'UNAUTHENTICATED', message: 'Sign in required.' } };

describe('requireAuth', () => {
  it('no credentials → 401 in the C-02 error format', async () => {
    const res = await f.app.request('/api/probe');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(UNAUTH);
  });

  it('a session resolves { actor, kind: session, scopes: [read, write] }', async () => {
    const res = await f.app.request('/api/probe', { headers: { cookie } });
    expect(await res.json()).toMatchObject({
      actor: { id: f.ids.ana, kind: 'person' },
      kind: 'session',
      scopes: ['read', 'write'],
    });
  });

  it('a valid bearer resolves the agent with read scope', async () => {
    const res = await f.app.request('/api/probe', {
      headers: { authorization: `Bearer ${f.agentToken}` },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      actor: {
        id: f.ids.agent,
        orgId: f.ids.org,
        kind: 'agent',
        displayName: 'Status Agent',
        ownerActorId: f.ids.ana,
      },
      kind: 'token',
      scopes: ['read'],
    });
  });

  it('a revoked bearer → 401', async () => {
    await f.h.client.query('UPDATE actor_token SET revoked_at = now() WHERE id = $1', [
      f.agentTokenId,
    ]);
    const res = await f.app.request('/api/probe', {
      headers: { authorization: `Bearer ${f.agentToken}` },
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(UNAUTH);
  });

  it('an invalid bearer never falls back to a valid cookie; non-Bearer schemes → 401', async () => {
    for (const authorization of [
      'Bearer cg_agent_nope',
      'Basic YWJjOmRlZg==',
      `bearer ${f.agentToken}`,
      '',
    ]) {
      const res = await f.app.request('/api/probe', { headers: { authorization, cookie } });
      expect(res.status).toBe(401);
    }
  });

  it('public allowlist is exact method + path', async () => {
    expect((await f.app.request('/api/health')).status).toBe(200);
    expect((await f.app.request('/api/session/x')).status).toBe(401);
    expect((await f.app.request('/api/demo/actors/extra')).status).toBe(401);
    expect(
      (await f.app.request('/api/session', { method: 'PUT', headers: { 'x-cg-csrf': '1' } }))
        .status,
    ).toBe(401);
    expect((await f.app.request('/api/session')).status).toBe(401);
  });

  it('HEAD uses the GET allowlist entry (health probes), and only that', async () => {
    expect((await f.app.request('/api/health', { method: 'HEAD' })).status).toBe(200);
    // HEAD on a protected GET path still needs auth.
    expect((await f.app.request('/api/session', { method: 'HEAD' })).status).toBe(401);
  });
});

describe('CSRF guard', () => {
  it('cookie + POST without X-CG-CSRF → 403 FORBIDDEN', async () => {
    const res = await f.app.request('/api/probe', { method: 'POST', headers: { cookie } });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      ok: false,
      error: { code: 'FORBIDDEN', message: 'Missing CSRF header.' },
    });
    const wrongValue = await f.app.request('/api/probe', {
      method: 'POST',
      headers: { cookie, 'x-cg-csrf': 'yes' },
    });
    expect(wrongValue.status).toBe(403);
  });

  it('cookie + POST with X-CG-CSRF: 1 passes; GET needs no header', async () => {
    const post = await f.app.request('/api/probe', {
      method: 'POST',
      headers: { cookie, 'x-cg-csrf': '1' },
    });
    expect(post.status).toBe(200);
    expect((await f.app.request('/api/probe', { headers: { cookie } })).status).toBe(200);
  });

  it('bearer requests are exempt', async () => {
    const res = await f.app.request('/api/probe', {
      method: 'POST',
      headers: { authorization: `Bearer ${f.agentToken}` },
    });
    expect(res.status).toBe(200);
  });

  it('POST and DELETE /api/session require the header too (login/logout CSRF)', async () => {
    const login = await f.app.request('/api/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ passcode: TEST_PASSCODE, actorId: f.ids.ana }),
    });
    expect(login.status).toBe(403);
    expect(login.headers.get('set-cookie')).toBeNull();
    const logout = await f.app.request('/api/session', { method: 'DELETE', headers: { cookie } });
    expect(logout.status).toBe(403);
    expect(logout.headers.get('set-cookie')).toBeNull();
  });
});
