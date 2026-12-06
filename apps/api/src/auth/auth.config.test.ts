// Auth config fails closed (no default secret; names variables, never values).
import { describe, expect, it } from 'vitest';
import { AuthConfigError, EXAMPLE_SESSION_SECRET, loadAuthConfig } from './config.js';

const SECRET = 'unit-test-secret-abcdefghijklmnopqrstuvwxyz';
const PASS = 'harbour-light-demo';

function errorOf(fn: () => unknown): AuthConfigError {
  try {
    fn();
  } catch (e) {
    if (e instanceof AuthConfigError) return e;
    throw e;
  }
  throw new Error('expected AuthConfigError');
}

describe('loadAuthConfig', () => {
  it('accepts a valid demo config (explicit local dev: not Secure, not Vercel)', () => {
    expect(
      loadAuthConfig({
        SESSION_SECRET: SECRET,
        DEMO_MODE: 'true',
        DEMO_PASSCODE: PASS,
        CG_LOCAL_DEV: '1',
      }),
    ).toEqual({
      sessionSecret: SECRET,
      demoMode: true,
      demoPasscode: PASS,
      secureCookies: false,
      onVercel: false,
    });
  });

  it('requires SESSION_SECRET of at least 32 characters, without echoing it', () => {
    expect(errorOf(() => loadAuthConfig({})).variables).toEqual(['SESSION_SECRET']);
    const e = errorOf(() => loadAuthConfig({ SESSION_SECRET: 'short-secret-value' }));
    expect(e.variables).toEqual(['SESSION_SECRET']);
    expect(e.message).not.toContain('short-secret-value');
  });

  it('DEMO_MODE=true needs DEMO_PASSCODE; only the exact string "true" enables demo', () => {
    const e = errorOf(() => loadAuthConfig({ SESSION_SECRET: SECRET, DEMO_MODE: 'true' }));
    expect(e.variables).toEqual(['DEMO_PASSCODE']);
    const off = loadAuthConfig({ SESSION_SECRET: SECRET, DEMO_MODE: 'TRUE', DEMO_PASSCODE: PASS });
    expect(off.demoMode).toBe(false);
    expect(off.demoPasscode).toBeNull();
  });

  it('Secure cookies when NODE_ENV=production', () => {
    const c = loadAuthConfig({ SESSION_SECRET: SECRET, NODE_ENV: 'production' });
    expect(c.secureCookies).toBe(true);
    expect(c.onVercel).toBe(false);
  });

  it('Secure cookies (and x-real-ip trust) when VERCEL=1', () => {
    const c = loadAuthConfig({ SESSION_SECRET: SECRET, VERCEL: '1' });
    expect(c.secureCookies).toBe(true);
    expect(c.onVercel).toBe(true);
  });

  it('refuses the .env.example placeholder secret in production and on Vercel', () => {
    for (const env of [{ NODE_ENV: 'production' }, { VERCEL: '1' }]) {
      const e = errorOf(() => loadAuthConfig({ ...env, SESSION_SECRET: EXAMPLE_SESSION_SECRET }));
      expect(e.variables).toEqual(['SESSION_SECRET']);
      expect(e.message).not.toContain(EXAMPLE_SESSION_SECRET);
    }
    // In explicit local dev the placeholder is tolerated so a copied .env.example runs.
    const local = { CG_LOCAL_DEV: '1', DEMO_MODE: 'true', DEMO_PASSCODE: PASS };
    expect(loadAuthConfig({ ...local, SESSION_SECRET: EXAMPLE_SESSION_SECRET }).sessionSecret).toBe(
      EXAMPLE_SESSION_SECRET,
    );
  });

  // T-005 security #3: local dev is opt-in; a missing variable fails closed.
  it.each([
    ['CG_LOCAL_DEV missing (NODE_ENV unset)', {}],
    ['CG_LOCAL_DEV not exactly "1"', { CG_LOCAL_DEV: 'true' }],
    ['DEMO_MODE off', { CG_LOCAL_DEV: '1', DEMO_MODE: 'false' }],
    ['DATABASE_URL set', { CG_LOCAL_DEV: '1', DATABASE_URL: 'postgres://fake:fake@127.0.0.1:1/f' }],
    ['VERCEL=1', { CG_LOCAL_DEV: '1', VERCEL: '1' }],
    ['NODE_ENV=production', { CG_LOCAL_DEV: '1', NODE_ENV: 'production' }],
  ])('without full local-dev opt-in (%s): Secure cookie, placeholder refused', (_n, extra) => {
    const base = { DEMO_MODE: 'true', DEMO_PASSCODE: PASS, ...extra };
    expect(loadAuthConfig({ ...base, SESSION_SECRET: SECRET }).secureCookies).toBe(true);
    const e = errorOf(() => loadAuthConfig({ ...base, SESSION_SECRET: EXAMPLE_SESSION_SECRET }));
    expect(e.variables).toEqual(['SESSION_SECRET']);
  });
});
