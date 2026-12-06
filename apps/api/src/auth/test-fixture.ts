// Test-only helper for the auth tests. Fictional data: Meridian Labs, Ana Ríos, Kenji Sato,
// Status Agent. Config values are fictional and built in code; .env is never read.
import { createAgentToken } from '@cg/core/auth';
import { actor } from '@cg/core/db';
import { uuidv7 } from '@cg/core';
import { createTestDb, type TestDb } from '@cg/core/testing';
import { createApp } from '../app.js';
import type { AuthConfig } from './config.js';

export const TEST_SECRET = 'test-only-session-secret-0123456789abcdef';
export const TEST_PASSCODE = 'meridian-harbour-demo';

export function testConfig(overrides: Partial<AuthConfig> = {}): AuthConfig {
  return {
    sessionSecret: TEST_SECRET,
    demoMode: true,
    demoPasscode: TEST_PASSCODE,
    secureCookies: false,
    onVercel: false,
    ...overrides,
  };
}

export interface Fixture {
  h: TestDb;
  app: ReturnType<typeof createApp>;
  ids: { org: string; ana: string; kenji: string; agent: string };
  agentToken: string;
  agentTokenId: string;
  clock: { ms: number };
  close: () => Promise<void>;
}

export async function setupAuth(configOverrides: Partial<AuthConfig> = {}): Promise<Fixture> {
  const h = await createTestDb();
  const ids = { org: uuidv7(), ana: uuidv7(), kenji: uuidv7(), agent: uuidv7() };
  await h.db.insert(actor).values([
    {
      id: ids.kenji,
      orgId: ids.org,
      kind: 'person',
      displayName: 'Kenji Sato',
      ownerActorId: null,
    },
    { id: ids.ana, orgId: ids.org, kind: 'person', displayName: 'Ana Ríos', ownerActorId: null },
  ]);
  await h.db.insert(actor).values({
    id: ids.agent,
    orgId: ids.org,
    kind: 'agent',
    displayName: 'Status Agent',
    ownerActorId: ids.ana,
  });
  const { token, tokenId } = await createAgentToken(h.db, { actorId: ids.agent });
  const clock = { ms: Date.parse('2026-12-06T09:00:00Z') };
  const app = createApp({
    db: h.db,
    config: testConfig(configOverrides),
    now: () => new Date(clock.ms),
    // Tests pick the client address explicitly.
    clientIp: (c) => ({ ip: c.req.header('x-test-ip') ?? 'unknown' }),
  });
  return { h, app, ids, agentToken: token, agentTokenId: tokenId, clock, close: () => h.close() };
}

/** POST /api/session with the CSRF header and a JSON body. */
export function signIn(
  app: Fixture['app'],
  body: unknown,
  headers: Record<string, string> = {},
): Promise<Response> {
  return Promise.resolve(
    app.request('/api/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-cg-csrf': '1', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

/** `name=value` part of a Set-Cookie header, ready for a Cookie request header. */
export function cookiePair(res: Response): string {
  const set = res.headers.get('set-cookie');
  if (!set) throw new Error('no Set-Cookie');
  return set.split(';')[0] ?? '';
}
