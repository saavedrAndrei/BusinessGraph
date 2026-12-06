// Actor lookups for auth, kept in core so the API never imports drizzle-orm directly.
import { asc, eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { actor } from '../db/schema.js';
import type { Actor } from '../ontology/types.js';

type ActorRow = typeof actor.$inferSelect;

/** DB row → C-01 `Actor` (exactly the contract fields). */
export function toActor(row: ActorRow): Actor {
  return {
    id: row.id,
    orgId: row.orgId,
    kind: row.kind,
    displayName: row.displayName,
    ownerActorId: row.ownerActorId ?? null,
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns the actor, or `null` when missing (or when `id` isn't a UUID, so the DB never errors). */
export async function findActorById(db: Db, id: string): Promise<Actor | null> {
  if (!UUID_RE.test(id)) return null;
  const rows = await db.select().from(actor).where(eq(actor.id, id)).limit(1);
  const row = rows[0];
  return row ? toActor(row) : null;
}

/** Persons only (agents never appear in the demo picker), ordered by display name. */
export async function listPersonActors(db: Db): Promise<Actor[]> {
  const rows = await db
    .select()
    .from(actor)
    .where(eq(actor.kind, 'person'))
    .orderBy(asc(actor.displayName), asc(actor.id));
  return rows.map(toActor);
}
