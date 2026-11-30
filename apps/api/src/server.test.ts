// Curl equivalent of the ticket's Verify step: a real Node HTTP server on a free port.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { start, type RunningServer } from './server.js';

let server: RunningServer;

beforeAll(async () => {
  server = await start({ port: 0 });
});

afterAll(async () => {
  await server.close();
});

describe('real server', () => {
  it('serves GET /api/health over a socket', async () => {
    const res = await fetch(`http://127.0.0.1:${String(server.port)}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});
