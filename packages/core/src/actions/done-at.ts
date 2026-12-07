// The single implementation of the C-01 `doneAt` rule (plan review m2). `deriveDoneAtMany` holds
// the rule; `deriveDoneAt` is its single-item form, so actions and the read layer (T-007) agree.
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { event } from '../db/schema.js';
import type { Stage } from '../ontology/types.js';
import type { DbOrTx } from '../policy/write-policy.js';

/**
 * `doneAt` of an item: when `stage = 'done'`, the `occurredAt` of the latest event for it whose
 * `payload.after.stage = 'done'` and whose `payload.before` is null or has a stage other than
 * done (the latest move into done). Null otherwise.
 *
 * Batch form: one query on `event_object_idx` for all done targets (no per-item queries).
 * Returns a map with an entry for every target id.
 */
export async function deriveDoneAtMany(
  db: DbOrTx,
  targets: ReadonlyArray<{ id: string; stage: Stage }>,
): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  for (const t of targets) out.set(t.id, null);
  const doneIds = [...new Set(targets.filter((t) => t.stage === 'done').map((t) => t.id))];
  if (doneIds.length === 0) return out;
  const rows = await db
    .selectDistinctOn([event.objectId], {
      objectId: event.objectId,
      occurredAt: event.occurredAt,
    })
    .from(event)
    .where(
      and(
        eq(event.objectType, 'item'),
        inArray(event.objectId, doneIds),
        sql`${event.payload} -> 'after' ->> 'stage' = 'done'`,
        // JSON null `before` (create) yields SQL NULL here, which IS DISTINCT FROM 'done'.
        sql`(${event.payload} -> 'before' ->> 'stage') IS DISTINCT FROM 'done'`,
      ),
    )
    .orderBy(event.objectId, desc(event.seq));
  for (const r of rows) out.set(r.objectId, r.occurredAt.toISOString());
  return out;
}

/** Single-item form of `deriveDoneAtMany` (same rule, same query). */
export async function deriveDoneAt(
  db: DbOrTx,
  target: { id: string; stage: Stage },
): Promise<string | null> {
  if (target.stage !== 'done') return null;
  const m = await deriveDoneAtMany(db, [target]);
  return m.get(target.id) ?? null;
}
