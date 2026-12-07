// openDb picks the database the way main.ts needs it (review T-005 finding 1).
// Env values are fictional and built in code; .env is never read.
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import { loadAuthConfig } from './auth/config.js';
import { AGENT_TOKEN_NOTICE, openDb, PGLITE_NOTICE } from './db.js';

const DEV_ENV = {
  SESSION_SECRET: 'dev-only-fake-session-secret-0123456789',
  DEMO_MODE: 'true',
  DEMO_PASSCODE: 'fake-demo-passcode',
  CG_LOCAL_DEV: '1',
};

describe('openDb', () => {
  it('uses Postgres when DATABASE_URL is set (no connection until the first query)', async () => {
    const log = vi.fn();
    const handle = await openDb(
      { DATABASE_URL: 'postgres://fake:fake@127.0.0.1:1/fake', NODE_ENV: 'production' },
      log,
    );
    expect('client' in handle).toBe(false); // not the PGlite handle
    expect(log).not.toHaveBeenCalled();
    await handle.close();
  });

  // Kept timeout (T-017): this test runs the real startup path (fresh PGlite + every
  // migration + C-07 seed), so the shared test-db snapshot can't apply. Measured 5.08 s with
  // the core and api suites running at the same time (tests/stress-suites.sh), over the 5 s
  // default; 15 s gives ~3x headroom. No assertion depends on it.
  it(
    'local demo dev: migrated, C-07-seeded in-memory PGlite, notice + token logged once, and the main.ts startup path serves requests',
    { timeout: 15_000 },
    async () => {
      const log = vi.fn();
      // Same steps as main.ts, minus the socket.
      const config = loadAuthConfig(DEV_ENV);
      const handle = await openDb(DEV_ENV, log);
      try {
        expect('client' in handle).toBe(true);
        expect(log).toHaveBeenCalledTimes(2);
        expect(log).toHaveBeenCalledWith(PGLITE_NOTICE);
        const tokenLines = log.mock.calls
          .map((c) => String(c[0]))
          .filter((l) => l.startsWith(AGENT_TOKEN_NOTICE));
        expect(tokenLines).toHaveLength(1);
        expect(tokenLines[0]?.slice(AGENT_TOKEN_NOTICE.length)).toMatch(
          /^cg_agent_[A-Za-z0-9_-]{43}$/,
        );

        const app = createApp({ db: handle.db, config });
        const health = await app.request('/api/health');
        expect(health.status).toBe(200);
        expect(await health.json()).toEqual({ ok: true });
        // Hits the actor table: proves migrations ran and the C-07 people were seeded.
        const actors = await app.request('/api/demo/actors');
        expect(actors.status).toBe(200);
        const body = (await actors.json()) as { actors: { displayName: string }[] };
        expect(body.actors.map((a) => a.displayName).sort()).toEqual([
          'Amara Okafor',
          'Ana Ríos',
          'Kenji Sato',
          'Lucas Weber',
          'Priya Nair',
        ]);
      } finally {
        await handle.close();
      }
    },
  );

  it.each([
    ['production', { ...DEV_ENV, NODE_ENV: 'production' }],
    ['Vercel', { ...DEV_ENV, VERCEL: '1' }],
    ['demo mode off', { ...DEV_ENV, DEMO_MODE: 'false' }],
    ['CG_LOCAL_DEV missing, NODE_ENV unset (security #3)', { ...DEV_ENV, CG_LOCAL_DEV: undefined }],
    ['CG_LOCAL_DEV not exactly "1"', { ...DEV_ENV, CG_LOCAL_DEV: 'yes' }],
  ])('throws without DATABASE_URL (%s)', async (_name, env) => {
    await expect(openDb(env, vi.fn())).rejects.toThrow(/DATABASE_URL is required/);
  });
});
