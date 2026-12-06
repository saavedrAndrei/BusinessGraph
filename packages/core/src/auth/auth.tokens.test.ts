// C-04 agent tokens (T-005 AC4, AC6). Fictional fixture: Meridian Labs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { actor, actorToken } from '../db/schema.js';
import { uuidv7 } from '../ids.js';
import { Actor } from '../ontology/types.js';
import { createTestDb, type TestDb } from '../testing/index.js';
import {
  AGENT_TOKEN_RE,
  createAgentToken,
  findActorById,
  hashAgentToken,
  listPersonActors,
  resolveAgentToken,
} from './index.js';

const ORG = uuidv7();
const ANA = uuidv7();
const KENJI = uuidv7();
const AGENT = uuidv7();

let h: TestDb;

beforeEach(async () => {
  h = await createTestDb();
  await h.db.insert(actor).values([
    { id: ANA, orgId: ORG, kind: 'person', displayName: 'Ana Ríos', ownerActorId: null },
    { id: KENJI, orgId: ORG, kind: 'person', displayName: 'Kenji Sato', ownerActorId: null },
  ]);
  await h.db.insert(actor).values({
    id: AGENT,
    orgId: ORG,
    kind: 'agent',
    displayName: 'Status Agent',
    ownerActorId: ANA,
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await h.close();
});

describe('createAgentToken', () => {
  it('returns a well-formed plaintext once and stores only its SHA-256 hex', async () => {
    const { tokenId, token } = await createAgentToken(h.db, { actorId: AGENT });
    expect(token).toMatch(AGENT_TOKEN_RE);
    const rows = await h.db.select().from(actorToken).where(eq(actorToken.id, tokenId));
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row?.tokenHash).toBe(hashAgentToken(token));
    expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.scopes).toEqual(['read']);
    expect(row?.orgId).toBe(ORG);
    // No column holds the plaintext (or its random part).
    expect(JSON.stringify(row)).not.toContain(token.slice('cg_agent_'.length));
  });

  it('generates distinct tokens', async () => {
    const a = await createAgentToken(h.db, { actorId: AGENT });
    const b = await createAgentToken(h.db, { actorId: AGENT });
    expect(a.token).not.toBe(b.token);
  });

  it('refuses a person actor and an unknown actor', async () => {
    await expect(createAgentToken(h.db, { actorId: ANA })).rejects.toThrow(/agent/);
    await expect(createAgentToken(h.db, { actorId: uuidv7() })).rejects.toThrow(/agent/);
  });

  it('logs nothing', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    const { token } = await createAgentToken(h.db, { actorId: AGENT });
    await resolveAgentToken(h.db, token);
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });
});

describe('resolveAgentToken', () => {
  it('resolves a valid token to the agent with read scope and credential kind token', async () => {
    const { token } = await createAgentToken(h.db, { actorId: AGENT });
    const res = await resolveAgentToken(h.db, token);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.identity.kind).toBe('token');
    expect(res.identity.scopes).toEqual(['read']);
    expect(Actor.parse(res.identity.actor)).toEqual({
      id: AGENT,
      orgId: ORG,
      kind: 'agent',
      displayName: 'Status Agent',
      ownerActorId: ANA,
    });
  });

  it('returns revoked for a revoked token', async () => {
    const { tokenId, token } = await createAgentToken(h.db, { actorId: AGENT });
    await h.db
      .update(actorToken)
      .set({ revokedAt: new Date('2026-12-01T00:00:00Z') })
      .where(eq(actorToken.id, tokenId));
    expect(await resolveAgentToken(h.db, token)).toEqual({ ok: false, reason: 'revoked' });
  });

  it('returns invalid for unknown and malformed tokens', async () => {
    await createAgentToken(h.db, { actorId: AGENT });
    const unknown = 'cg_agent_' + 'A'.repeat(43);
    expect(await resolveAgentToken(h.db, unknown)).toEqual({ ok: false, reason: 'invalid' });
    for (const bad of [
      '',
      'cg_agent_short',
      'Bearer x',
      'cg_agent_' + 'A'.repeat(44),
      "cg_agent_' OR 1=1 --",
    ]) {
      expect(await resolveAgentToken(h.db, bad)).toEqual({ ok: false, reason: 'invalid' });
    }
  });
});

describe('actor lookups', () => {
  it('listPersonActors excludes agents, orders by name and returns the C-01 shape', async () => {
    const list = await listPersonActors(h.db);
    expect(list.map((a) => a.displayName)).toEqual(['Ana Ríos', 'Kenji Sato']);
    for (const a of list) expect(Actor.parse(a)).toEqual(a);
  });

  it('findActorById returns null for unknown or non-UUID ids', async () => {
    expect(await findActorById(h.db, uuidv7())).toBeNull();
    expect(await findActorById(h.db, 'not-a-uuid')).toBeNull();
    expect((await findActorById(h.db, KENJI))?.displayName).toBe('Kenji Sato');
  });
});
