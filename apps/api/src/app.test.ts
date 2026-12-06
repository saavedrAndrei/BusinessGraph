import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setupAuth, type Fixture } from './auth/test-fixture.js';

let f: Fixture;

beforeAll(async () => {
  f = await setupAuth();
});

afterAll(async () => {
  await f.close();
});

describe('GET /api/health', () => {
  it('returns 200 { ok: true } as JSON', async () => {
    const res = await f.app.request('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(await res.json()).toEqual({ ok: true });
  });
});
