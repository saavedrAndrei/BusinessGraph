// Serverless lazy entry: fails closed, never caches a failed init, reuses a good one.
// Env values are fictional and built in code.
import { describe, expect, it, vi } from 'vitest';
import { createLazyHandler, type FetchHandler } from './serverless.js';

const req = () => new Request('https://demo.example.test/api/health');

describe('createLazyHandler', () => {
  it('bad config on a deployed host: 500 INTERNAL, logs only the error name, no values', async () => {
    const logError = vi.fn();
    const secret = 'short-fake-secret';
    const handler = createLazyHandler(
      { VERCEL: '1', SESSION_SECRET: secret, DEMO_MODE: 'true', DEMO_PASSCODE: 'abc' },
      { max: 1, prepare: false },
      { logError },
    );
    const res = await handler(req());
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      ok: false,
      error: { code: 'INTERNAL', message: 'Internal error' },
    });
    expect(logError).toHaveBeenCalledWith('serverless init failed: AuthConfigError');
    const logged = JSON.stringify(logError.mock.calls) + text;
    expect(logged.includes(secret) || logged.includes('abc')).toBe(false);
  });

  it('valid config but no DATABASE_URL on Vercel: 500, never falls back to PGlite', async () => {
    const logError = vi.fn();
    const handler = createLazyHandler(
      {
        VERCEL: '1',
        CG_LOCAL_DEV: '1',
        SESSION_SECRET: 'unit-test-secret-abcdefghijklmnopqrstuvwxyz',
        DEMO_MODE: 'true',
        DEMO_PASSCODE: 'unit-test-passcode-long-enough',
      },
      {},
      { logError },
    );
    expect((await handler(req())).status).toBe(500);
    expect(logError).toHaveBeenCalledWith('serverless init failed: Error');
  });

  it('a failed init is retried on the next request, then reused once it works', async () => {
    const ok: FetchHandler = () => Promise.resolve(new Response('ok'));
    const init = vi
      .fn<() => Promise<FetchHandler>>()
      .mockRejectedValueOnce(new Error('cold db'))
      .mockResolvedValue(ok);
    const handler = createLazyHandler({}, {}, { init, logError: vi.fn() });
    expect((await handler(req())).status).toBe(500);
    expect(await (await handler(req())).text()).toBe('ok');
    expect(await (await handler(req())).text()).toBe('ok');
    expect(init).toHaveBeenCalledTimes(2);
  });
});
