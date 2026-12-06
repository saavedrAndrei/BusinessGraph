// GC-13 auth-required, API part: board call without a session → 401; wrong passcode → 401 and
// no cookie; correct → signed in; sign out → cookie cleared; board call again → 401.
// The board route arrives with T-008; auth runs before routing, so 401 is already decided here.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cookiePair, setupAuth, signIn, TEST_PASSCODE, type Fixture } from './test-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await setupAuth();
});
afterAll(async () => {
  await f.close();
});

describe('GC-13 auth-required (API part)', () => {
  it('runs the full sequence', async () => {
    const board = '/api/projects/01900000-0000-7000-8000-0000000000aa/board';

    const anon = await f.app.request(board);
    expect(anon.status).toBe(401);

    const wrong = await signIn(f.app, { passcode: 'not-the-passcode', actorId: f.ids.ana });
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get('set-cookie')).toBeNull();
    const wrongBody = (await wrong.json()) as { error: { message: string } };
    expect(wrongBody.error.message).toMatch(/Wrong passcode/);

    const ok = await signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.ana });
    expect(ok.status).toBe(204);
    const cookie = cookiePair(ok);
    expect((await f.app.request('/api/session', { headers: { cookie } })).status).toBe(200);
    expect((await f.app.request(board, { headers: { cookie } })).status).not.toBe(401);

    const out = await f.app.request('/api/session', {
      method: 'DELETE',
      headers: { cookie, 'x-cg-csrf': '1' },
    });
    expect(out.status).toBe(204);
    expect(out.headers.get('set-cookie')).toContain('Max-Age=0');

    // The browser has dropped the cookie.
    expect((await f.app.request(board)).status).toBe(401);
  });
});
