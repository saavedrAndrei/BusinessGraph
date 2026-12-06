// The single implementation of the C-01 `doneAt` rule (plan review m2). T-007's read layer
// should reuse this instead of writing its own copy.
import { and, desc, eq, sql } from 'drizzle-orm';
import { event } from '../db/schema.js';
import type { Stage } from '../ontology/types.js';
import type { DbOrTx } from '../policy/write-policy.js';

/**
 * `doneAt` of an item: when `stage = 'done'`, the `occurredAt` of the latest event for it whose
 * `payload.after.stage = 'done'` and whose `payload.before` is null or has a stage other than
 * done (the latest move into done). Null otherwise. One lookup on `event_object_idx`.
 */
export async function deriveDoneAt(
  db: DbOrTx,
  target: { id: string; stage: Stage },
): Promise<string | null> {
  if (target.stage !== 'done') return null;
  const [row] = await db
    .select({ occurredAt: event.occurredAt })
    .from(event)
    .where(
      and(
        eq(event.objectType, 'item'),
        eq(event.objectId, target.id),
        sql`${event.payload} -> 'after' ->> 'stage' = 'done'`,
        // JSON null `before` (create) yields SQL NULL here, which IS DISTINCT FROM 'done'.
        sql`(${event.payload} -> 'before' ->> 'stage') IS DISTINCT FROM 'done'`,
      ),
    )
    .orderBy(desc(event.seq))
    .limit(1);
  return row ? row.occurredAt.toISOString() : null;
}
