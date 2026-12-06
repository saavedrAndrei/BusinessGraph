// C-04 session routes and demo actors (T-005 AC2).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readSessionCookie, SESSION_TTL_S } from './session.js';
import {
  cookiePair,
  setupAuth,
  signIn,
  TEST_PASSCODE,
  TEST_SECRET,
  type Fixture,
} from './test-fixture.js';

let f: Fixture;
afterEach(async () => {
  await f.close();
});

describe('GET /api/demo/actors', () => {
  beforeEach(async () => {
    f = await setupAuth();
  });

  it('is public and returns persons only, by displayName, in C-01 shape', async () => {
    const res = await f.app.request('/api/demo/actors');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      actors: { id: string; displayName: string; kind: string }[];
    };
    expect(body.actors.map((a) => a.displayName)).toEqual(['Ana Ríos', 'Kenji Sato']);
    expect(body.actors.every((a) => a.kind === 'person')).toBe(true);
    expect(Object.keys(body.actors[0] ?? {}).sort()).toEqual(
      ['displayName', 'id', 'kind', 'orgId', 'ownerActorId'].sort(),
    );
  });
});

describe('DEMO_MODE off', () => {
  beforeEach(async () => {
    f = await setupAuth({ demoMode: false, demoPasscode: null });
  });

  it('returns 404 for the actor picker and for sign-in', async () => {
    const actors = await f.app.request('/api/demo/actors');
    expect(actors.status).toBe(404);
    expect(await actors.json()).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Not found.' },
    });
    const res = await signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.ana });
    expect(res.status).toBe(404);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('still accepts bearer tokens', async () => {
    const res = await f.app.request('/api/session', {
      headers: { authorization: `Bearer ${f.agentToken}` },
    });
    expect(res.status).toBe(200);
  });
});

describe('POST/GET/DELETE /api/session', () => {
  beforeEach(async () => {
    f = await setupAuth();
  });

  it('signs in with 204 and a cg_session cookie with the C-04 flags', async () => {
    const res = await signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.ana });
    expect(res.status).toBe(204);
    const set = res.headers.get('set-cookie') ?? '';
    expect(set).toMatch(/^cg_session=/);
    expect(set).toContain('HttpOnly');
    expect(set).toContain('SameSite=Lax');
    expect(set).toContain(`Max-Age=${String(SESSION_TTL_S)}`);
    expect(set).toContain('Path=/');
    expect(set).not.toContain('Secure');
    expect(set).not.toContain(TEST_PASSCODE);
    expect(set).not.toContain('Ana');
  });

  it('sets Secure when secureCookies is on', async () => {
    await f.close();
    f = await setupAuth({ secureCookies: true });
    const res = await signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.ana });
    expect(res.headers.get('set-cookie')).toContain('; Secure');
  });

  it('GET /api/session returns the signed-in actor', async () => {
    const cookie = cookiePair(
      await signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.kenji }),
    );
    const res = await f.app.request('/api/session', { headers: { cookie } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      actor: {
        id: f.ids.kenji,
        orgId: f.ids.org,
        kind: 'person',
        displayName: 'Kenji Sato',
        ownerActorId: null,
      },
    });
  });

  it('wrong passcode, agent actor and unknown actor give one identical 401, no cookie', async () => {
    const attempts = [
      { passcode: 'wrong', actorId: f.ids.ana },
      { passcode: TEST_PASSCODE, actorId: f.ids.agent },
      { passcode: TEST_PASSCODE, actorId: '01900000-0000-7000-8000-000000000000' },
    ];
    const seen: { body: string; headers: string }[] = [];
    for (const a of attempts) {
      const res = await signIn(f.app, a);
      expect(res.status).toBe(401);
      expect(res.headers.get('set-cookie')).toBeNull();
      const headers = [...res.headers.entries()].filter(([k]) => k !== 'date');
      seen.push({ body: await res.text(), headers: JSON.stringify(headers) });
    }
    expect(JSON.parse(seen[0]?.body ?? '')).toEqual({
      ok: false,
      error: { code: 'UNAUTHENTICATED', message: 'Wrong passcode or unknown person.' },
    });
    expect(new Set(seen.map((s) => s.body)).size).toBe(1);
    expect(new Set(seen.map((s) => s.headers)).size).toBe(1);
  });

  it('invalid bodies get 400 VALIDATION_FAILED', async () => {
    for (const body of [
      'not json',
      {},
      { passcode: '', actorId: f.ids.ana },
      { passcode: 'x', actorId: 'nope' },
    ]) {
      const res = await signIn(f.app, body);
      expect(res.status).toBe(400);
      const json = (await res.json()) as { ok: boolean; error: { code: string } };
      expect(json.error.code).toBe('VALIDATION_FAILED');
      expect(res.headers.get('set-cookie')).toBeNull();
    }
  });

  it('rejects a tampered cookie', async () => {
    const cookie = cookiePair(await signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.ana }));
    const value = decodeURIComponent(cookie.slice('cg_session='.length));
    const [payload, sig] = value.split('.');
    const forged = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(payload ?? '', 'base64url').toString()),
        sub: f.ids.kenji,
      }),
    ).toString('base64url');
    for (const bad of [
      `cg_session=${encodeURIComponent(`${forged}.${sig ?? ''}`)}`,
      `cg_session=${encodeURIComponent(`${payload ?? ''}.AAAA`)}`,
      'cg_session=garbage',
    ]) {
      const res = await f.app.request('/api/session', { headers: { cookie: bad } });
      expect(res.status).toBe(401);
    }
  });

  it('expires after 12 h by the payload, even if the browser re-sends the cookie', async () => {
    const cookie = cookiePair(await signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.ana }));
    f.clock.ms += (SESSION_TTL_S - 1) * 1000;
    expect((await f.app.request('/api/session', { headers: { cookie } })).status).toBe(200);
    f.clock.ms += 2 * 1000;
    expect((await f.app.request('/api/session', { headers: { cookie } })).status).toBe(401);
  });

  it('validates iat and exp - iat in the signed payload', async () => {
    const now = new Date(f.clock.ms);
    const nowS = Math.floor(now.getTime() / 1000);
    const { serializeSigned } = await import('hono/utils/cookie');
    const make = async (p: object) => {
      const v = Buffer.from(JSON.stringify(p)).toString('base64url');
      return (await serializeSigned('cg_session', v, TEST_SECRET)).split(';')[0] ?? '';
    };
    const future = await make({
      v: 1,
      sub: f.ids.ana,
      iat: nowS + 3600,
      exp: nowS + 3600 + SESSION_TTL_S,
    });
    const long = await make({ v: 1, sub: f.ids.ana, iat: nowS, exp: nowS + SESSION_TTL_S * 10 });
    const ok = await make({ v: 1, sub: f.ids.ana, iat: nowS + 30, exp: nowS + 30 + SESSION_TTL_S });
    expect(await readSessionCookie({ cookieHeader: future, secret: TEST_SECRET, now })).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await readSessionCookie({ cookieHeader: long, secret: TEST_SECRET, now })).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect((await readSessionCookie({ cookieHeader: ok, secret: TEST_SECRET, now })).ok).toBe(true);
    expect(
      await readSessionCookie({
        cookieHeader: ok,
        secret: 'another-secret-0123456789abcdefghij',
        now,
      }),
    ).toEqual({ ok: false, reason: 'invalid' });
  });

  it('DELETE clears the cookie with 204 and is idempotent', async () => {
    const cookie = cookiePair(await signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.ana }));
    const res = await f.app.request('/api/session', {
      method: 'DELETE',
      headers: { cookie, 'x-cg-csrf': '1' },
    });
    expect(res.status).toBe(204);
    const set = res.headers.get('set-cookie') ?? '';
    expect(set).toMatch(/^cg_session=;/);
    expect(set).toContain('Max-Age=0');
    expect(set).toContain('Path=/');
    expect(set).toContain('HttpOnly');
    const again = await f.app.request('/api/session', {
      method: 'DELETE',
      headers: { 'x-cg-csrf': '1' },
    });
    expect(again.status).toBe(204);
  });

  it('a session for an actor that no longer is a person is rejected', async () => {
    const cookie = cookiePair(await signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.ana }));
    await f.h.client.exec(
      `UPDATE actor SET kind = 'agent', owner_actor_id = '${f.ids.kenji}' WHERE id = '${f.ids.ana}'`,
    );
    expect((await f.app.request('/api/session', { headers: { cookie } })).status).toBe(401);
  });
});
