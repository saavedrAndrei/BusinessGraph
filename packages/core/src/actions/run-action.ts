// C-02 action registry: the only write path. Check order (see reports/T-004-impl.md §3):
//   1. actor is not a person in the DB      → FORBIDDEN (agents always, even for unknown names)
//   2. unknown action name                  → NOT_FOUND
//   3. input fails its schema               → VALIDATION_FAILED (state-independent, leaks nothing)
//   --- transaction ---
//   4. target missing, or caller not a project member → NOT_FOUND (same message either way)
//   5. caller doesn't own the lane          → FORBIDDEN
//   6. lock lane FOR UPDATE, read the clock once, lock and re-read the item
//   7. business rules                       → RULE_VIOLATION
//   8. conditional write on version         → VERSION_CONFLICT
//   9. one event + lane.last_updated_at, same transaction
import { and, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { event, item, lane, phase } from '../db/schema.js';
import { uuidv7 } from '../ids.js';
import {
  type Actor,
  type ActionName,
  EventPayload,
  type Item,
  type Stage,
} from '../ontology/types.js';
import {
  canWriteLane,
  type DbOrTx,
  isProjectMember,
  isWritingPerson,
} from '../policy/write-policy.js';
import { deriveDoneAt } from './done-at.js';
import { ActionError, notFound } from './errors.js';
import { createPayload, deletePayload, movePayload, renamePayload } from './payloads.js';
import {
  ActionInputSchemas,
  type ActionErrorCode,
  type ActionFailure,
  type ActionResponse,
  type ActionRule,
  type ActionSuccess,
  ItemCreateInput,
  ItemDeleteInput,
  ItemMoveInput,
  ItemRenameInput,
} from './schemas.js';

export interface ActionContext {
  db: Db;
  /** Injected clock. Read exactly once per action, after the lane lock is held. */
  clock: () => Date;
  /** Receives unexpected errors (T-008 logs them). Never reflected in the response. */
  onInternalError?: (err: unknown) => void;
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type LaneRow = typeof lane.$inferSelect;
type ItemRow = typeof item.$inferSelect;
interface Env {
  actor: Actor;
  clock: () => Date;
}
interface Outcome {
  result: unknown;
  eventId: string;
}

// ---------------------------------------------------------------- helpers

function fail(code: ActionErrorCode, message: string, details?: unknown): ActionFailure {
  return details === undefined
    ? { ok: false, error: { code, message } }
    : { ok: false, error: { code, message, details } };
}

function rule(name: ActionRule, message: string): ActionError {
  return new ActionError('RULE_VIOLATION', message, { rule: name });
}

const versionConflict = (): ActionError =>
  new ActionError('VERSION_CONFLICT', 'The item changed since you loaded it; reload and retry');

/** Steps 4–5: lane exists in the caller's org and project, and the caller owns it. */
async function loadWritableLane(tx: Tx, actor: Actor, laneId: string): Promise<LaneRow> {
  const [row] = await tx.select().from(lane).where(eq(lane.id, laneId));
  if (!row || row.orgId !== actor.orgId) throw notFound();
  if (!(await isProjectMember(tx, actor.id, row.projectId))) throw notFound();
  if (!canWriteLane(actor, row)) {
    throw new ActionError('FORBIDDEN', 'You can only change items in your own lane');
  }
  return row;
}

/** Step 6: serializes writers on one lane; the clock is read only once the lock is held (M1). */
async function lockLane(tx: Tx, env: Env, laneId: string): Promise<Date> {
  const locked = await tx
    .select({ id: lane.id })
    .from(lane)
    .where(eq(lane.id, laneId))
    .for('update');
  if (locked.length === 0) throw notFound();
  return env.clock();
}

/** Steps 4–6 for item actions. Lock order is always lane → item. */
async function loadWritableItem(
  tx: Tx,
  env: Env,
  itemId: string,
): Promise<{ row: ItemRow; laneRow: LaneRow; now: Date }> {
  const [peek] = await tx.select({ laneId: item.laneId }).from(item).where(eq(item.id, itemId));
  if (!peek) throw notFound();
  const laneRow = await loadWritableLane(tx, env.actor, peek.laneId);
  const now = await lockLane(tx, env, laneRow.id);
  const [row] = await tx.select().from(item).where(eq(item.id, itemId)).for('update');
  if (row?.laneId !== laneRow.id) throw notFound();
  return { row, laneRow, now };
}

/** Next position at the end of a column (0 for an empty column), computed under the lane lock. */
async function nextPosition(
  tx: Tx,
  laneId: string,
  stage: Stage,
  excludeId?: string,
): Promise<number> {
  const where = and(
    eq(item.laneId, laneId),
    eq(item.stage, stage),
    excludeId === undefined ? undefined : ne(item.id, excludeId),
  );
  const [row] = await tx
    .select({ next: sql<number>`coalesce(max(${item.position}), -1) + 1`.mapWith(Number) })
    .from(item)
    .where(where);
  return row?.next ?? 0;
}

/** Step 9: exactly one event and the lane freshness bump. */
async function recordEvent(
  tx: Tx,
  env: Env,
  laneRow: LaneRow,
  now: Date,
  action: ActionName,
  objectId: string,
  payload: EventPayload,
): Promise<string> {
  const id = uuidv7();
  await tx.insert(event).values({
    id,
    orgId: laneRow.orgId,
    occurredAt: now,
    actorId: env.actor.id,
    action,
    objectType: 'item',
    objectId,
    payload: EventPayload.parse(payload),
  });
  await tx.update(lane).set({ lastUpdatedAt: now }).where(eq(lane.id, laneRow.id));
  return id;
}

async function toApiItem(db: DbOrTx, row: ItemRow): Promise<Item> {
  return {
    id: row.id,
    laneId: row.laneId,
    phaseId: row.phaseId,
    title: row.title,
    stage: row.stage,
    position: row.position,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    doneAt: await deriveDoneAt(db, row),
  };
}

// ---------------------------------------------------------------- handlers

async function createItem(
  tx: Tx,
  env: Env,
  input: z.output<typeof ItemCreateInput>,
): Promise<Outcome> {
  const laneRow = await loadWritableLane(tx, env.actor, input.laneId);
  const now = await lockLane(tx, env, laneRow.id);
  // A missing phase and another project's phase give the same error (no existence leak).
  const ph = await tx
    .select({ id: phase.id })
    .from(phase)
    .where(and(eq(phase.id, input.phaseId), eq(phase.projectId, laneRow.projectId)));
  if (ph.length === 0)
    throw rule('phase_not_in_project', 'The phase does not belong to this project');

  const position = await nextPosition(tx, laneRow.id, input.stage);
  const [row] = await tx
    .insert(item)
    .values({
      id: uuidv7(),
      orgId: laneRow.orgId,
      laneId: laneRow.id,
      phaseId: input.phaseId,
      title: input.title,
      stage: input.stage,
      position,
      version: 1,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  if (!row) throw new Error('item insert returned no row');
  const eventId = await recordEvent(
    tx,
    env,
    laneRow,
    now,
    'item.create',
    row.id,
    createPayload(row),
  );
  return { result: { item: await toApiItem(tx, row) }, eventId };
}

async function renameItem(
  tx: Tx,
  env: Env,
  input: z.output<typeof ItemRenameInput>,
): Promise<Outcome> {
  const { row: current, laneRow, now } = await loadWritableItem(tx, env, input.itemId);
  const [row] = await tx
    .update(item)
    .set({ title: input.title, version: sql`${item.version} + 1`, updatedAt: now })
    .where(and(eq(item.id, current.id), eq(item.version, input.version)))
    .returning();
  if (!row) throw versionConflict();
  const eventId = await recordEvent(
    tx,
    env,
    laneRow,
    now,
    'item.rename',
    row.id,
    renamePayload(current, row),
  );
  return { result: { item: await toApiItem(tx, row) }, eventId };
}

async function moveItem(tx: Tx, env: Env, input: z.output<typeof ItemMoveInput>): Promise<Outcome> {
  const { row: current, laneRow, now } = await loadWritableItem(tx, env, input.itemId);
  // Moving to the current stage re-appends it to the end of that column (plan review Q2).
  const position = await nextPosition(tx, laneRow.id, input.toStage, current.id);
  const [row] = await tx
    .update(item)
    .set({ stage: input.toStage, position, version: sql`${item.version} + 1`, updatedAt: now })
    .where(and(eq(item.id, current.id), eq(item.version, input.version)))
    .returning();
  if (!row) throw versionConflict();
  const eventId = await recordEvent(
    tx,
    env,
    laneRow,
    now,
    'item.move',
    row.id,
    movePayload(current, row),
  );
  return { result: { item: await toApiItem(tx, row) }, eventId };
}

async function deleteItem(
  tx: Tx,
  env: Env,
  input: z.output<typeof ItemDeleteInput>,
): Promise<Outcome> {
  const { row: current, laneRow, now } = await loadWritableItem(tx, env, input.itemId);
  if (current.stage === 'done') {
    throw rule('done_items_cannot_be_deleted', 'Done items cannot be deleted');
  }
  const [row] = await tx
    .delete(item)
    .where(and(eq(item.id, current.id), eq(item.version, input.version)))
    .returning();
  if (!row) throw versionConflict();
  const eventId = await recordEvent(
    tx,
    env,
    laneRow,
    now,
    'item.delete',
    row.id,
    deletePayload(row),
  );
  return { result: { deletedItemId: row.id }, eventId };
}

// ---------------------------------------------------------------- registry

type Prepared =
  { ok: true; run: (tx: Tx, env: Env) => Promise<Outcome> } | { ok: false; details: unknown };

function entry<S extends z.ZodType>(
  schema: S,
  handler: (tx: Tx, env: Env, input: z.output<S>) => Promise<Outcome>,
): (input: unknown) => Prepared {
  return (input) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) return { ok: false, details: z.flattenError(parsed.error).fieldErrors };
    const data = parsed.data;
    return { ok: true, run: (tx, env) => handler(tx, env, data) };
  };
}

const registry: Record<ActionName, (input: unknown) => Prepared> = {
  'item.create': entry(ActionInputSchemas['item.create'], createItem),
  'item.rename': entry(ActionInputSchemas['item.rename'], renameItem),
  'item.move': entry(ActionInputSchemas['item.move'], moveItem),
  'item.delete': entry(ActionInputSchemas['item.delete'], deleteItem),
};

function isActionName(name: string): name is ActionName {
  return Object.hasOwn(registry, name);
}

/**
 * Runs one action as `actor`. Never throws: expected failures come back as C-02 error bodies,
 * anything unexpected as `INTERNAL` (details go only to `ctx.onInternalError`).
 */
export function runAction<N extends ActionName>(
  ctx: ActionContext,
  actor: Actor,
  name: N,
  input: unknown,
): Promise<ActionResponse<N>>;
export function runAction(
  ctx: ActionContext,
  actor: Actor,
  name: string,
  input: unknown,
): Promise<ActionResponse>;
export async function runAction(
  ctx: ActionContext,
  actor: Actor,
  name: string,
  input: unknown,
): Promise<ActionResponse> {
  try {
    if (!(await isWritingPerson(ctx.db, actor))) {
      return fail('FORBIDDEN', 'Only people can change items, and only in their own lane');
    }
    if (!isActionName(name)) return fail('NOT_FOUND', 'Unknown action');
    const prepared = registry[name](input);
    if (!prepared.ok) return fail('VALIDATION_FAILED', 'Invalid input', prepared.details);
    const env: Env = { actor, clock: ctx.clock };
    const out = await ctx.db.transaction((tx) => prepared.run(tx, env));
    const success: ActionSuccess = {
      ok: true,
      result: out.result as ActionSuccess['result'],
      eventId: out.eventId,
    };
    return success;
  } catch (err) {
    if (err instanceof ActionError) return fail(err.code, err.message, err.details);
    ctx.onInternalError?.(err);
    return fail('INTERNAL', 'Internal error');
  }
}
