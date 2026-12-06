// C-04: 10 failed passcode attempts per IP per 10 min → 429 (T-005 AC3).
import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultClientIp, normaliseIp } from './client-ip.js';
import { createFailureLimiter } from './rate-limit.js';
import { setupAuth, signIn, TEST_PASSCODE, type Fixture } from './test-fixture.js';

describe('passcode rate limit (API)', () => {
  let f: Fixture;
  beforeEach(async () => {
    f = await setupAuth();
  });
  afterEach(async () => {
    await f.close();
  });

  const wrong = (ip: string) =>
    signIn(f.app, { passcode: 'wrong', actorId: f.ids.ana }, { 'x-test-ip': ip });
  const right = (ip: string) =>
    signIn(f.app, { passcode: TEST_PASSCODE, actorId: f.ids.ana }, { 'x-test-ip': ip });

  it('allows 10 failures, then 429 even with the correct passcode; other IPs unaffected', async () => {
    for (let i = 0; i < 10; i++) expect((await wrong('198.51.100.7')).status).toBe(401);
    const blocked = await right('198.51.100.7');
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('set-cookie')).toBeNull();
    expect(Number(blocked.headers.get('retry-after'))).toBe(600);
    expect(await blocked.json()).toEqual({
      ok: false,
      error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later.' },
    });
    expect((await right('198.51.100.8')).status).toBe(204);
  });

  it('opens again once the window has passed; 429s do not extend the lockout', async () => {
    for (let i = 0; i < 10; i++) await wrong('198.51.100.7');
    f.clock.ms += 5 * 60_000;
    expect((await right('198.51.100.7')).status).toBe(429);
    f.clock.ms += 5 * 60_000;
    expect((await right('198.51.100.7')).status).toBe(204);
  });

  it('malformed bodies count as failures', async () => {
    for (let i = 0; i < 10; i++) {
      expect((await signIn(f.app, 'nope', { 'x-test-ip': '192.0.2.4' })).status).toBe(400);
    }
    expect((await right('192.0.2.4')).status).toBe(429);
  });

  it('20 parallel wrong attempts from one IP: at most 10 get 401, the rest 429 (security #1)', async () => {
    const statuses = (
      await Promise.all(Array.from({ length: 20 }, () => wrong('198.51.100.20')))
    ).map((r) => r.status);
    const n401 = statuses.filter((s) => s === 401).length;
    const n429 = statuses.filter((s) => s === 429).length;
    expect(n401 + n429).toBe(20);
    expect(n401).toBeLessThanOrEqual(10);
    expect(n401).toBe(10); // the limiter is exact in one process
    expect(n429).toBe(10);
    expect((await right('198.51.100.20')).status).toBe(429);
  });

  it('successes release their reservation: 15 sequential sign-ins never lock out', async () => {
    for (let i = 0; i < 15; i++) expect((await right('198.51.100.21')).status).toBe(204);
    for (let i = 0; i < 10; i++) expect((await wrong('198.51.100.21')).status).toBe(401);
    expect((await right('198.51.100.21')).status).toBe(429);
  });

  it('a success does not reset the counter', async () => {
    for (let i = 0; i < 9; i++) await wrong('192.0.2.5');
    expect((await right('192.0.2.5')).status).toBe(204);
    expect((await wrong('192.0.2.5')).status).toBe(401);
    expect((await right('192.0.2.5')).status).toBe(429);
  });
});

describe('createFailureLimiter', () => {
  it('prunes old failures and caps tracked keys', () => {
    const clock = { ms: 0 };
    const l = createFailureLimiter({
      max: 2,
      windowMs: 1000,
      now: () => new Date(clock.ms),
      maxKeys: 3,
    });
    l.recordFailure('a');
    l.recordFailure('a');
    expect(l.check('a')).toEqual({ limited: true, retryAfterS: 1 });
    clock.ms = 1000;
    expect(l.check('a')).toEqual({ limited: false });
    expect(l.size()).toBe(0);
    for (const k of ['k1', 'k2', 'k3', 'k4']) l.recordFailure(k);
    expect(l.size()).toBe(3);
  });

  it('release removes exactly one reserved attempt', () => {
    const clock = { ms: 0 };
    const l = createFailureLimiter({ max: 2, windowMs: 1000, now: () => new Date(clock.ms) });
    l.recordFailure('a');
    clock.ms = 10;
    const at = l.recordFailure('a');
    expect(l.check('a').limited).toBe(true);
    l.release('a', at);
    expect(l.check('a')).toEqual({ limited: false });
    l.release('a', at); // already released: no-op
    l.release('a', 12345); // unknown timestamp: no-op
    l.release('missing', 0);
    expect(l.size()).toBe(1);
    expect(l.check('a')).toEqual({ limited: false });
  });
});

describe('defaultClientIp', () => {
  const probe = (onVercel: boolean, env?: object) => {
    const app = new Hono();
    app.get('/', (c) => c.json(defaultClientIp({ onVercel })(c)));
    return (headers: Record<string, string>) => app.request('/', { headers }, env);
  };
  const spoof = { 'x-forwarded-for': '203.0.113.1', 'x-real-ip': '203.0.113.2' };

  it('off Vercel ignores headers and uses the socket address (::ffff: normalised)', async () => {
    const socket = { incoming: { socket: { remoteAddress: '::ffff:10.1.2.3' } } };
    expect(await (await probe(false, socket)(spoof)).json()).toEqual({ ip: '10.1.2.3' });
    expect(await (await probe(false)(spoof)).json()).toEqual({ ip: 'unknown' });
  });

  it('on Vercel reads only x-real-ip', async () => {
    expect(await (await probe(true)(spoof)).json()).toEqual({ ip: '203.0.113.2' });
  });

  it('on Vercel, a missing x-real-ip is flagged and falls into the shared bucket', async () => {
    expect(await (await probe(true)({ 'x-forwarded-for': '203.0.113.1' })).json()).toEqual({
      ip: 'unknown',
      anomaly: 'missing_x_real_ip',
    });
  });

  it('normaliseIp', () => {
    expect(normaliseIp('::FFFF:192.0.2.1')).toBe('192.0.2.1');
    expect(normaliseIp('2001:db8::1')).toBe('2001:db8::1');
  });
});
