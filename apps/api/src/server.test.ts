// Curl equivalent of the ticket's Verify step: a real Node HTTP server on a free port.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { defaultClientIp } from './auth/client-ip.js';
import { setupAuth, testConfig, TEST_PASSCODE, type Fixture } from './auth/test-fixture.js';
import { start, type RunningServer } from './server.js';

let server: RunningServer;
let f: Fixture;

beforeAll(async () => {
  f = await setupAuth();
  // Real socket address resolution (not the test resolver from the fixture).
  const app = createApp({
    db: f.h.db,
    config: testConfig(),
    clientIp: defaultClientIp({ onVercel: false }),
  });
  server = await start({ port: 0, app });
});

afterAll(async () => {
  await server.close();
  await f.close();
});

describe('real server', () => {
  it('serves GET /api/health over a socket', async () => {
    const res = await fetch(`http://127.0.0.1:${String(server.port)}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('signs in over a socket (client address from the socket, not headers)', async () => {
    const res = await fetch(`http://127.0.0.1:${String(server.port)}/api/session`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-cg-csrf': '1',
        'x-forwarded-for': '203.0.113.9',
      },
      body: JSON.stringify({ passcode: TEST_PASSCODE, actorId: f.ids.ana }),
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/^cg_session=/);
  });
});
