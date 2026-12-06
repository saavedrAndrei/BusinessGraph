// Write policy (SPEC §5, US-06, D-006): only people write, and only to their own lane.
// Leads get no extra write rights. `isProjectMember` is also the read-visibility check that
// T-007 can reuse.
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { actor as actorTable, projectMember } from '../db/schema.js';
import type { Actor } from '../ontology/types.js';

/** A Drizzle database or an open transaction on it. */
export type DbOrTx = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

const ActorId = z.uuid();

/**
 * True only for a person whose row exists in the DB with the same org. Re-reading the row
 * means a caller-built `Actor` object can't claim `kind: 'person'` for an agent.
 */
export async function isWritingPerson(db: DbOrTx, actor: Actor): Promise<boolean> {
  if (actor.kind !== 'person') return false;
  if (!ActorId.safeParse(actor.id).success) return false;
  const [row] = await db
    .select({ kind: actorTable.kind, orgId: actorTable.orgId })
    .from(actorTable)
    .where(eq(actorTable.id, actor.id));
  return row !== undefined && row.kind === 'person' && row.orgId === actor.orgId;
}

export async function isProjectMember(
  db: DbOrTx,
  actorId: string,
  projectId: string,
): Promise<boolean> {
  const rows = await db
    .select({ actorId: projectMember.actorId })
    .from(projectMember)
    .where(and(eq(projectMember.projectId, projectId), eq(projectMember.actorId, actorId)));
  return rows.length > 0;
}

/** Owner-only: the lane's actor and nobody else (leads included). */
export function canWriteLane(actor: Pick<Actor, 'id'>, lane: { actorId: string }): boolean {
  return lane.actorId === actor.id;
}
