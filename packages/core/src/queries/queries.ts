// C-03 read queries. Every query resolves the caller through the read policy first; anything the
// caller can't see (or that doesn't exist, or has a malformed id) is the same NOT_FOUND (D-016).
// Queries never throw: unexpected errors become INTERNAL and go only to `onInternalError`.
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { deriveDoneAtMany } from '../actions/done-at.js';
import {
  actor as actorTable,
  event as eventTable,
  item as itemTable,
  lane as laneTable,
  phase as phaseTable,
  project as projectTable,
  projectMember,
} from '../db/schema.js';
import type { Actor, Event, Item, Lane, Stage } from '../ontology/types.js';
import { canReadProject, type Reader, resolveReader } from '../policy/read-policy.js';
import type { DbOrTx } from '../policy/write-policy.js';
import { freshnessOf, STALE_AFTER_DAYS } from './freshness.js';
import type { Board, ItemHistory, LaneView, ProjectList, StageItems } from './shapes.js';

export interface QueryContext {
  db: DbOrTx;
  /** Injected clock; read once per query (freshness and `generatedAt`). */
  clock: () => Date;
  /** Defaults to `STALE_AFTER_DAYS` (3). */
  staleAfterDays?: number;
  onInternalError?: (err: unknown) => void;
}

export type QueryErrorCode = 'NOT_FOUND' | 'VALIDATION_FAILED' | 'INTERNAL';
export type QueryResult<T> =
  { ok: true; result: T } | { ok: false; error: { code: QueryErrorCode; message: string } };

class QueryError extends Error {
  constructor(
    readonly code: QueryErrorCode,
    message: string,
  ) {
    super(message);
  }
}
const notFound = (): QueryError => new QueryError('NOT_FOUND', 'Not found');

const Id = z.uuid();
const isId = (v: unknown): v is string => Id.safeParse(v).success;

async function run<T>(ctx: QueryContext, body: () => Promise<T>): Promise<QueryResult<T>> {
  try {
    return { ok: true, result: await body() };
  } catch (err) {
    if (err instanceof QueryError)
      return { ok: false, error: { code: err.code, message: err.message } };
    ctx.onInternalError?.(err);
    return { ok: false, error: { code: 'INTERNAL', message: 'Internal error' } };
  }
}

async function requireReader(db: DbOrTx, caller: Actor): Promise<Reader> {
  const reader = await resolveReader(db, caller);
  if (!reader) throw notFound();
  return reader;
}

// ---------------------------------------------------------------- row mapping

type ItemRow = typeof itemTable.$inferSelect;
type LaneRow = typeof laneTable.$inferSelect;
type ActorRow = typeof actorTable.$inferSelect;

const toLane = (r: LaneRow): Lane => ({
  id: r.id,
  projectId: r.projectId,
  actorId: r.actorId,
  parentLaneId: r.parentLaneId,
  lastUpdatedAt: r.lastUpdatedAt.toISOString(),
});

const toActor = (r: ActorRow): Actor => ({
  id: r.id,
  orgId: r.orgId,
  kind: r.kind,
  displayName: r.displayName,
  ownerActorId: r.ownerActorId,
});

const toItem = (r: ItemRow, doneAt: string | null): Item => ({
  id: r.id,
  laneId: r.laneId,
  phaseId: r.phaseId,
  title: r.title,
  stage: r.stage,
  position: r.position,
  version: r.version,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
  doneAt,
});

/** Display-name order, independent of the database collation; id breaks ties. */
const collator = new Intl.Collator('en');
const byDisplayName = (a: { actor: Actor }, b: { actor: Actor }): number =>
  collator.compare(a.actor.displayName, b.actor.displayName) ||
  (a.actor.id < b.actor.id ? -1 : a.actor.id > b.actor.id ? 1 : 0);

/** Items of the given lanes (one query) with doneAt (one batch query), grouped by lane+stage. */
async function loadLaneItems(
  db: DbOrTx,
  laneIds: string[],
  phaseId: string | undefined,
): Promise<Map<string, StageItems>> {
  const grouped = new Map<string, StageItems>();
  for (const id of laneIds) grouped.set(id, { done: [], now: [], next: [] });
  if (laneIds.length === 0) return grouped;
  const rows = await db
    .select()
    .from(itemTable)
    .where(
      and(
        inArray(itemTable.laneId, laneIds),
        phaseId === undefined ? undefined : eq(itemTable.phaseId, phaseId),
      ),
    )
    .orderBy(asc(itemTable.position), asc(itemTable.id));
  const doneAt = await deriveDoneAtMany(db, rows);
  for (const r of rows) {
    grouped.get(r.laneId)?.[r.stage satisfies Stage].push(toItem(r, doneAt.get(r.id) ?? null));
  }
  return grouped;
}

// ---------------------------------------------------------------- queries

/** `GET /api/projects`: projects the caller (or the agent's owner) is a member of, by name. */
export function listProjects(ctx: QueryContext, caller: Actor): Promise<QueryResult<ProjectList>> {
  return run(ctx, async () => {
    const reader = await resolveReader(ctx.db, caller);
    if (!reader) return { projects: [] };
    const rows = await ctx.db
      .select({ id: projectTable.id, orgId: projectTable.orgId, name: projectTable.name })
      .from(projectTable)
      .innerJoin(projectMember, eq(projectMember.projectId, projectTable.id))
      .where(and(eq(projectMember.actorId, reader.personId), eq(projectTable.orgId, reader.orgId)))
      .orderBy(asc(projectTable.name), asc(projectTable.id));
    return { projects: rows };
  });
}

/** `GET /api/projects/:projectId/board?phaseId=`. The phase filter removes items, never lanes. */
export function getBoard(
  ctx: QueryContext,
  caller: Actor,
  projectId: string,
  opts: { phaseId?: string } = {},
): Promise<QueryResult<Board>> {
  return run(ctx, async () => {
    if (!isId(projectId)) throw notFound();
    if (opts.phaseId !== undefined && !isId(opts.phaseId)) {
      throw new QueryError('VALIDATION_FAILED', 'phaseId must be a UUID');
    }
    const db = ctx.db;
    const reader = await requireReader(db, caller);
    const [proj] = await db
      .select({ id: projectTable.id, orgId: projectTable.orgId, name: projectTable.name })
      .from(projectTable)
      .where(eq(projectTable.id, projectId));
    if (!proj || !(await canReadProject(db, reader, proj))) throw notFound();

    const now = ctx.clock();
    const staleAfterDays = ctx.staleAfterDays ?? STALE_AFTER_DAYS;
    const phases = await db
      .select({
        id: phaseTable.id,
        projectId: phaseTable.projectId,
        name: phaseTable.name,
        ordinal: phaseTable.ordinal,
      })
      .from(phaseTable)
      .where(eq(phaseTable.projectId, proj.id))
      .orderBy(asc(phaseTable.ordinal));
    // Every member's lane (lanes of non-members are not part of the board).
    const laneRows = await db
      .select({ lane: laneTable, actor: actorTable })
      .from(laneTable)
      .innerJoin(
        projectMember,
        and(
          eq(projectMember.projectId, laneTable.projectId),
          eq(projectMember.actorId, laneTable.actorId),
        ),
      )
      .innerJoin(actorTable, eq(actorTable.id, laneTable.actorId))
      .where(eq(laneTable.projectId, proj.id));
    const items = await loadLaneItems(
      db,
      laneRows.map((r) => r.lane.id),
      opts.phaseId,
    );
    const lanes: LaneView[] = laneRows
      .map((r) => ({
        lane: toLane(r.lane),
        actor: toActor(r.actor),
        freshness: freshnessOf(r.lane.lastUpdatedAt, now, staleAfterDays),
        items: items.get(r.lane.id) ?? { done: [], now: [], next: [] },
      }))
      .sort(byDisplayName);
    return {
      project: proj,
      phases,
      generatedAt: now.toISOString(),
      staleAfterDays,
      lanes,
    };
  });
}

/** `GET /api/lanes/:laneId`: one member's lane with freshness and items. */
export function getLane(
  ctx: QueryContext,
  caller: Actor,
  laneId: string,
): Promise<QueryResult<LaneView>> {
  return run(ctx, async () => {
    if (!isId(laneId)) throw notFound();
    const db = ctx.db;
    const reader = await requireReader(db, caller);
    const [row] = await db
      .select({ lane: laneTable, actor: actorTable })
      .from(laneTable)
      .innerJoin(
        projectMember,
        and(
          eq(projectMember.projectId, laneTable.projectId),
          eq(projectMember.actorId, laneTable.actorId),
        ),
      )
      .innerJoin(actorTable, eq(actorTable.id, laneTable.actorId))
      .where(eq(laneTable.id, laneId));
    if (!row) throw notFound();
    if (!(await canReadProject(db, reader, { id: row.lane.projectId, orgId: row.lane.orgId }))) {
      throw notFound();
    }
    const now = ctx.clock();
    const items = await loadLaneItems(db, [row.lane.id], undefined);
    return {
      lane: toLane(row.lane),
      actor: toActor(row.actor),
      freshness: freshnessOf(row.lane.lastUpdatedAt, now, ctx.staleAfterDays ?? STALE_AFTER_DAYS),
      items: items.get(row.lane.id) ?? { done: [], now: [], next: [] },
    };
  });
}

/**
 * `GET /api/items/:itemId/history`. A live item is authorized through its lane. A deleted item
 * has no row (and `event.object_id` has no FK), so it is authorized through its create event's
 * `payload.after.laneId`. No readable lane → NOT_FOUND, same as a random id.
 */
export function getItemHistory(
  ctx: QueryContext,
  caller: Actor,
  itemId: string,
): Promise<QueryResult<ItemHistory>> {
  return run(ctx, async () => {
    if (!isId(itemId)) throw notFound();
    const db = ctx.db;
    const reader = await requireReader(db, caller);

    const [live] = await db.select().from(itemTable).where(eq(itemTable.id, itemId));
    let laneId: string | undefined = live?.laneId;
    if (!live) {
      const [created] = await db
        .select({ laneId: sql<unknown>`${eventTable.payload} -> 'after' ->> 'laneId'` })
        .from(eventTable)
        .where(
          and(
            eq(eventTable.objectType, 'item'),
            eq(eventTable.objectId, itemId),
            eq(eventTable.action, 'item.create'),
          ),
        )
        .orderBy(asc(eventTable.seq))
        .limit(1);
      laneId = isId(created?.laneId) ? created.laneId : undefined;
    }
    if (laneId === undefined) throw notFound();
    const [ln] = await db
      .select({ projectId: laneTable.projectId, orgId: laneTable.orgId })
      .from(laneTable)
      .where(eq(laneTable.id, laneId));
    if (!ln || !(await canReadProject(db, reader, { id: ln.projectId, orgId: ln.orgId }))) {
      throw notFound();
    }

    const eventRows = await db
      .select()
      .from(eventTable)
      .where(
        and(
          eq(eventTable.objectType, 'item'),
          eq(eventTable.objectId, itemId),
          eq(eventTable.orgId, ln.orgId),
        ),
      )
      .orderBy(asc(eventTable.seq));
    const events: Event[] = eventRows.map((e) => ({
      seq: e.seq,
      id: e.id,
      orgId: e.orgId,
      occurredAt: e.occurredAt.toISOString(),
      actorId: e.actorId,
      action: e.action,
      objectType: e.objectType,
      objectId: e.objectId,
      payload: e.payload,
    }));
    let item: Item | null = null;
    if (live) {
      const doneAt = await deriveDoneAtMany(db, [live]);
      item = toItem(live, doneAt.get(live.id) ?? null);
    }
    return { item, events };
  });
}
