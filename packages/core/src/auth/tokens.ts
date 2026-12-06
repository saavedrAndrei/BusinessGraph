// SPEC C-04 agent tokens. Plaintext exists only in createAgentToken's return value; only the
// SHA-256 hex is stored. Nothing in this module logs.
import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { actor, actorToken } from '../db/schema.js';
import { toActor } from './actors.js';
import type { AuthResult, Scope } from './types.js';

export const AGENT_TOKEN_PREFIX = 'cg_agent_';
/** 32 random bytes in base64url = 43 characters. */
export const AGENT_TOKEN_RE = /^cg_agent_[A-Za-z0-9_-]{43}$/;

export function generateAgentToken(): string {
  return AGENT_TOKEN_PREFIX + randomBytes(32).toString('base64url');
}

/** SHA-256 hex over the full token string, prefix included. */
export function hashAgentToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Creates a `read` token for an existing agent actor. Returns the plaintext exactly once:
 * it can't be recovered later. Printing it is the caller's job (seed CLI, T-006).
 * Throws if the actor is missing or isn't an agent.
 */
export async function createAgentToken(
  db: Db,
  opts: { actorId: string; now?: () => Date },
): Promise<{ tokenId: string; token: string }> {
  const rows = await db.select().from(actor).where(eq(actor.id, opts.actorId)).limit(1);
  const row = rows[0];
  if (!row || row.kind !== 'agent') {
    throw new Error('createAgentToken: actorId must reference an existing agent actor.');
  }
  const token = generateAgentToken();
  const createdAt = (opts.now ?? (() => new Date()))();
  const inserted = await db
    .insert(actorToken)
    .values({
      orgId: row.orgId,
      actorId: row.id,
      tokenHash: hashAgentToken(token),
      scopes: ['read'],
      createdAt,
    })
    .returning({ id: actorToken.id });
  const tokenId = inserted[0]?.id;
  if (!tokenId) throw new Error('createAgentToken: insert returned no row.');
  return { tokenId, token };
}

const KNOWN_SCOPES: ReadonlySet<string> = new Set<Scope>(['read', 'write']);

/** Resolves a bearer token. Malformed → `invalid` without touching the DB. */
export async function resolveAgentToken(db: Db, plaintext: string): Promise<AuthResult> {
  if (!AGENT_TOKEN_RE.test(plaintext)) return { ok: false, reason: 'invalid' };
  const rows = await db
    .select({ token: actorToken, actor })
    .from(actorToken)
    .innerJoin(actor, eq(actorToken.actorId, actor.id))
    .where(eq(actorToken.tokenHash, hashAgentToken(plaintext)))
    .limit(1);
  const row = rows[0];
  if (!row) return { ok: false, reason: 'invalid' };
  if (row.token.revokedAt !== null) return { ok: false, reason: 'revoked' };
  if (row.actor.kind !== 'agent') return { ok: false, reason: 'invalid' };
  const scopes = row.token.scopes.filter((s): s is Scope => KNOWN_SCOPES.has(s));
  return { ok: true, identity: { actor: toActor(row.actor), kind: 'token', scopes } };
}
