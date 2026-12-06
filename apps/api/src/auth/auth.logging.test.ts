// No console output ever contains the passcode, a token plaintext or a cookie value (AC4, §5).
// The failure reason goes on the context for T-008's request logger instead.
import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { AppEnv } from '../app.js';
import {
  cookiePair,
  setupAuth,
  signIn,
  TEST_PASSCODE,
  TEST_SECRET,
  type Fixture,
} from './test-fixture.js';

let f: Fixture;
let spies: MockInstance[];

beforeEach(async () => {
  f = await setupAuth();
  spies = (['log', 'info', 'warn', 'error', 'debug', 'trace'] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation(() => undefined),
  );
});
afterEach(async () => {
  vi.restoreAllMocks();
  await f.close();
});

describe('auth logging', () => {
  // Real guarantee today: `authFailure` on the context. The console half is a regression guard
  // (T-005 writes nothing to the console); T-008 reuses the secret list for its request log line.
  it('sets authFailure on the context for the outer logger (undefined on success, "invalid" on a bad bearer)', async () => {
    let seenReason: unknown;
    f.app.get('/api/probe', (c) => c.json({ ok: true }));
    // Stand-in for T-008's request logger: outermost middleware reading the context.
    const outer = new Hono<AppEnv>();
    outer.use('*', async (c, next) => {
      await next();
      seenReason = c.get('authFailure');
    });
    outer.route('/', f.app);

    const ok = await signIn(outer, { passcode: TEST_PASSCODE, actorId: f.ids.ana });
    const cookie = cookiePair(ok);
    await signIn(outer, { passcode: 'wrong-passcode-123', actorId: f.ids.ana });
    await outer.request('/api/probe', { headers: { cookie } });
    expect(seenReason).toBeUndefined();
    await outer.request('/api/probe', { headers: { authorization: `Bearer ${f.agentToken}` } });
    await outer.request('/api/probe', { headers: { authorization: 'Bearer cg_agent_bad' } });

    const output = spies
      .flatMap((s) => s.mock.calls.map((args) => JSON.stringify(args)))
      .join('\n');
    for (const secret of [
      TEST_PASSCODE,
      'wrong-passcode-123',
      f.agentToken,
      cookie.split('=')[1] ?? '',
      TEST_SECRET,
    ]) {
      expect(output).not.toContain(secret);
    }
    expect(seenReason).toBe('invalid');
  });
});
