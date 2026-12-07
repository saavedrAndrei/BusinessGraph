// Read policy (SPEC §5, D-008, D-016). A person reads the projects they are a member of; an
// agent reads exactly what its owning person reads. Anything else is invisible, and invisible
// looks the same as missing (the query layer returns NOT_FOUND for both).
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { actor as actorTable } from '../db/schema.js';
import type { Actor } from '../ontology/types.js';
import { type DbOrTx, isProjectMember } from './write-policy.js';

const Id = z.uuid();

/** The person whose visibility the caller has, re-read from the DB. */
export interface Reader {
  personId: string;
  orgId: string;
}

/**
 * Resolves the caller to the person whose visibility applies. The caller object is never
 * trusted for `kind` or `ownerActorId`: both come from the DB row, which must exist in the
 * caller's org. An agent maps to its owner, who must be a person in the same org.
 * Returns null when the caller can read nothing.
 */
export async function resolveReader(db: DbOrTx, caller: Actor): Promise<Reader | null> {
  if (!Id.safeParse(caller.id).success || !Id.safeParse(caller.orgId).success) return null;
  const [row] = await db
    .select({
      kind: actorTable.kind,
      orgId: actorTable.orgId,
      ownerActorId: actorTable.ownerActorId,
    })
    .from(actorTable)
    .where(and(eq(actorTable.id, caller.id), eq(actorTable.orgId, caller.orgId)));
  if (!row) return null;
  if (row.kind === 'person') return { personId: caller.id, orgId: row.orgId };
  // kind is 'agent' here (DB check constraint); an agent always has an owner, but check anyway.
  if (row.ownerActorId === null) return null;
  const [owner] = await db
    .select({ kind: actorTable.kind })
    .from(actorTable)
    .where(and(eq(actorTable.id, row.ownerActorId), eq(actorTable.orgId, row.orgId)));
  if (owner?.kind !== 'person') return null;
  return { personId: row.ownerActorId, orgId: row.orgId };
}

/** A reader sees a project iff it is in their org and they are a member of it. */
export async function canReadProject(
  db: DbOrTx,
  reader: Reader,
  project: { id: string; orgId: string },
): Promise<boolean> {
  if (project.orgId !== reader.orgId) return false;
  return isProjectMember(db, reader.personId, project.id);
}
