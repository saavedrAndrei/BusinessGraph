import { describe, expect, it } from 'vitest';
import { app } from './app.js';

describe('GET /api/health', () => {
  it('returns 200 { ok: true } as JSON', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(await res.json()).toEqual({ ok: true });
  });
});
