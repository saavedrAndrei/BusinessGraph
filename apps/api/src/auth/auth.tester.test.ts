// Tester-added (T-005 round 1): behavior through the real wiring (loadAuthConfig → createApp
// with the default client-IP resolver), which the fixture-based tests bypass.
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadAuthConfig } from './config.js';
import { setupAuth, signIn, TEST_PASSCODE, TEST_SECRET, type Fixture } from './test-fixture.js';

const env = { SESSION_SECRET: TEST_SECRET, DEMO_MODE: 'true', DEMO_PASSCODE: TEST_PASSCODE };

describe('config', () => {
  it('missing secret or demo passcode fails closed at load time', () => {
    expect(() => loadAuthConfig({})).toThrow();
    expect(() => loadAuthConfig({ SESSION_SECRET: TEST_SECRET, DEMO_MODE: 'true' })).toThrow();
  });
});

describe('real wiring', () => {
  let f: Fixture;
  afterEach(async () => {
    await f.close();
  });

  it('rotating X-Forwarded-For / X-Real-IP off Vercel does not evade the rate limit', async () => {
    f = await setupAuth();
    const app = createApp({ db: f.h.db, config: loadAuthConfig(env) });
    for (let i = 0; i < 10; i++) {
      const res = await signIn(
        app,
        { passcode: 'wrong', actorId: f.ids.ana },
        { 'x-forwarded-for': `203.0.113.${String(i)}`, 'x-real-ip': `198.51.100.${String(i)}` },
      );
      expect(res.status).toBe(401);
    }
    const res = await signIn(
      app,
      { passcode: TEST_PASSCODE, actorId: f.ids.ana },
      { 'x-forwarded-for': '203.0.113.99', 'x-real-ip': '198.51.100.99' },
    );
    expect(res.status).toBe(429);
  });

  it('on Vercel, a different x-real-ip is a different bucket', async () => {
    f = await setupAuth();
    const app = createApp({ db: f.h.db, config: loadAuthConfig({ ...env, VERCEL: '1' }) });
    for (let i = 0; i < 10; i++) {
      await signIn(app, { passcode: 'wrong', actorId: f.ids.ana }, { 'x-real-ip': '198.51.100.1' });
    }
    const blocked = await signIn(
      app,
      { passcode: TEST_PASSCODE, actorId: f.ids.ana },
      { 'x-real-ip': '198.51.100.1' },
    );
    expect(blocked.status).toBe(429);
    const other = await signIn(
      app,
      { passcode: TEST_PASSCODE, actorId: f.ids.ana },
      { 'x-real-ip': '198.51.100.2' },
    );
    expect(other.status).toBe(204);
  });

  it.each([{ NODE_ENV: 'production' }, { VERCEL: '1' }])(
    'cookie is Secure+HttpOnly+SameSite=Lax+12h with %o',
    async (extra) => {
      f = await setupAuth();
      const app = createApp({ db: f.h.db, config: loadAuthConfig({ ...env, ...extra }) });
      const res = await signIn(
        app,
        { passcode: TEST_PASSCODE, actorId: f.ids.ana },
        { 'x-real-ip': '192.0.2.50' },
      );
      const set = res.headers.get('set-cookie') ?? '';
      for (const flag of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Max-Age=43200']) {
        expect(set).toContain(flag);
      }
    },
  );

  it('DB holds only the SHA-256 of an issued agent token', async () => {
    f = await setupAuth();
    const { rows } = await f.h.client.query('SELECT * FROM actor_token WHERE id = $1', [
      f.agentTokenId,
    ]);
    const dump = JSON.stringify(rows);
    expect(dump).not.toContain(f.agentToken);
    expect(dump).not.toContain(f.agentToken.slice('cg_agent_'.length));
    expect(dump).toContain(createHash('sha256').update(f.agentToken).digest('hex'));
  });
});
