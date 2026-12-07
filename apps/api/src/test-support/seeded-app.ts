// Test-only: seeded C-07 world (fictional Meridian Labs) behind the real app, with a captured
// request log. Excluded from the build.
import { event, item, type Db } from '@cg/core/db';
import { seedDemo, type SeedResult } from '@cg/core/seed';
import { createTestDb, type TestDb } from '@cg/core/testing';
import { createApp } from '../app.js';
import { cookiePair, signIn, TEST_PASSCODE, testConfig } from '../auth/test-fixture.js';
import type { RequestLogLine } from '../http/request-log.js';

export const DEMO_NOW = new Date('2026-12-07T09:00:00Z');

export interface SeededApp {
  h: TestDb;
  app: ReturnType<typeof createApp>;
  seed: SeedResult;
  lines: RequestLogLine[];
  close: () => Promise<void>;
}

export async function setupSeeded(opts: { db?: (db: Db) => Db } = {}): Promise<SeededApp> {
  const h = await createTestDb();
  const seed = await seedDemo(h.db, { now: DEMO_NOW });
  const lines: RequestLogLine[] = [];
  const app = createApp({
    db: opts.db ? opts.db(h.db) : h.db,
    config: testConfig(),
    now: () => DEMO_NOW,
    clientIp: () => ({ ip: '203.0.113.7' }),
    log: (l) => lines.push(l),
  });
  return { h, app, seed, lines, close: () => h.close() };
}

/** Signs in through POST /api/session; returns the Cookie header value. */
export async function session(s: SeededApp, who: keyof SeedResult['lanes']): Promise<string> {
  const res = await signIn(s.app, { actorId: s.seed.actors[who].id, passcode: TEST_PASSCODE });
  if (res.status !== 204) throw new Error(`sign-in failed: ${String(res.status)}`);
  return cookiePair(res);
}

export type Cred = { cookie: string } | { token: string };

function authHeaders(cred: Cred): Record<string, string> {
  return 'cookie' in cred
    ? { cookie: cred.cookie, 'x-cg-csrf': '1' }
    : { authorization: `Bearer ${cred.token}` };
}

export function act(
  s: SeededApp,
  cred: Cred,
  name: string,
  input: unknown,
  extra: { body?: string; headers?: Record<string, string> | undefined } = {},
): Promise<Response> {
  return Promise.resolve(
    s.app.request(`/api/actions/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaders(cred), ...extra.headers },
      body: extra.body ?? JSON.stringify({ input }),
    }),
  );
}

export function get(s: SeededApp, cred: Cred | null, path: string): Promise<Response> {
  return Promise.resolve(s.app.request(path, { headers: cred ? authHeaders(cred) : {} }));
}

export async function itemRow(s: SeededApp, itemId: string) {
  const row = (await s.h.db.select().from(item)).find((r) => r.id === itemId);
  if (!row) throw new Error('no item');
  return row;
}

export async function eventCount(s: SeededApp): Promise<number> {
  return (await s.h.db.select().from(event)).length;
}
