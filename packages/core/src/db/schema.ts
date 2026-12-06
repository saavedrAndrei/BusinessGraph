// ARCHITECTURE §3 data model as Drizzle tables. Single source for the generated SQL in drizzle/.
//
// Conventions:
// - Every table has `org_id` (D-011). No `org` table in R1, so it has no FK.
// - IDs are UUIDv7 set by the app ($defaultFn); there is no DB default.
// - FKs use the Postgres default ON DELETE NO ACTION: nothing cascades, anywhere.
// - Timestamps: actions MUST set every timestamp (created_at, updated_at, last_updated_at,
//   occurred_at) from the injected clock (T-004). The `now()` defaults are only a fallback for
//   ad-hoc inserts; `now()` is the transaction start time, not the demo clock.
// - `item` has no `done_at` column: `doneAt` is derived from events (see ontology/types.ts).
// - `event` is append-only: migration 0001_event_immutable adds triggers that reject UPDATE,
//   DELETE and TRUNCATE. `demo:reset` must drop and recreate schemas, never DELETE/TRUNCATE.
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigserial,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { uuidv7 } from '../ids.js';
import type { ActionName, ActorKind, EventPayload, ProjectRole, Stage } from '../ontology/types.js';

const pk = () =>
  uuid('id')
    .primaryKey()
    .$defaultFn(() => uuidv7());
const orgId = () => uuid('org_id').notNull();
const ts = (name: string) =>
  timestamp(name, { withTimezone: true, mode: 'date' }).notNull().defaultNow();

export const actor = pgTable(
  'actor',
  {
    id: pk(),
    orgId: orgId(),
    kind: text('kind').$type<ActorKind>().notNull(),
    displayName: text('display_name').notNull(),
    ownerActorId: uuid('owner_actor_id').references((): AnyPgColumn => actor.id),
  },
  (t) => [
    index('actor_org_idx').on(t.orgId),
    check('actor_kind_check', sql`${t.kind} IN ('person', 'agent')`),
    // Agents always have an owning person; people never do (ARCHITECTURE §6, C-07).
    check('actor_owner_check', sql`(${t.kind} = 'agent') = (${t.ownerActorId} IS NOT NULL)`),
  ],
);

export const project = pgTable(
  'project',
  { id: pk(), orgId: orgId(), name: text('name').notNull() },
  (t) => [index('project_org_idx').on(t.orgId)],
);

export const phase = pgTable(
  'phase',
  {
    id: pk(),
    orgId: orgId(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => project.id),
    name: text('name').notNull(),
    ordinal: integer('ordinal').notNull(),
  },
  (t) => [
    unique('phase_project_ordinal_uq').on(t.projectId, t.ordinal),
    check('phase_ordinal_check', sql`${t.ordinal} >= 1`),
  ],
);

export const projectMember = pgTable(
  'project_member',
  {
    orgId: orgId(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => project.id),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => actor.id),
    role: text('role').$type<ProjectRole>().notNull(),
  },
  (t) => [
    primaryKey({ name: 'project_member_pk', columns: [t.projectId, t.actorId] }),
    index('project_member_actor_idx').on(t.actorId),
    check('project_member_role_check', sql`${t.role} IN ('member', 'lead')`),
  ],
);

export const lane = pgTable(
  'lane',
  {
    id: pk(),
    orgId: orgId(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => project.id),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => actor.id),
    parentLaneId: uuid('parent_lane_id').references((): AnyPgColumn => lane.id),
    lastUpdatedAt: ts('last_updated_at'),
  },
  (t) => [
    unique('lane_project_actor_uq').on(t.projectId, t.actorId),
    index('lane_actor_idx').on(t.actorId),
  ],
);

export const item = pgTable(
  'item',
  {
    id: pk(),
    orgId: orgId(),
    laneId: uuid('lane_id')
      .notNull()
      .references(() => lane.id),
    phaseId: uuid('phase_id')
      .notNull()
      .references(() => phase.id),
    title: text('title').notNull(),
    stage: text('stage').$type<Stage>().notNull(),
    position: integer('position').notNull(),
    version: integer('version').notNull().default(1),
    createdAt: ts('created_at'),
    updatedAt: ts('updated_at'),
  },
  (t) => [
    index('item_board_idx').on(t.laneId, t.stage, t.position),
    index('item_phase_idx').on(t.phaseId),
    check('item_stage_check', sql`${t.stage} IN ('next', 'now', 'done')`),
    check('item_position_check', sql`${t.position} >= 0`),
    check('item_version_check', sql`${t.version} >= 1`),
  ],
);

export const event = pgTable(
  'event',
  {
    seq: bigserial('seq', { mode: 'number' }).notNull().unique('event_seq_uq'),
    id: pk(),
    orgId: orgId(),
    occurredAt: ts('occurred_at'),
    // NO ACTION: an actor with events cannot be deleted.
    actorId: uuid('actor_id')
      .notNull()
      .references(() => actor.id),
    action: text('action').$type<ActionName>().notNull(),
    objectType: text('object_type').$type<'item'>().notNull(),
    // Deliberately no FK: history must survive item deletion (C-03).
    objectId: uuid('object_id').notNull(),
    payload: jsonb('payload').$type<EventPayload>().notNull(),
  },
  (t) => [
    // Serves item history and the doneAt lookup (latest move into done).
    index('event_object_idx').on(t.objectType, t.objectId, t.seq),
    index('event_org_seq_idx').on(t.orgId, t.seq),
    check(
      'event_action_check',
      sql`${t.action} IN ('item.create', 'item.rename', 'item.move', 'item.delete')`,
    ),
    check('event_object_type_check', sql`${t.objectType} = 'item'`),
  ],
);

export const actorToken = pgTable(
  'actor_token',
  {
    id: pk(),
    orgId: orgId(),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => actor.id),
    /** SHA-256 hex of the plaintext token (C-04). */
    tokenHash: text('token_hash').notNull().unique('actor_token_hash_uq'),
    scopes: text('scopes')
      .array()
      .notNull()
      .default(sql`'{read}'::text[]`),
    createdAt: ts('created_at'),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
  },
  (t) => [
    index('actor_token_actor_idx').on(t.actorId),
    // R1 allows only `read`. v2 write scopes (ARCHITECTURE §9) need a migration that widens this.
    check(
      'actor_token_scopes_check',
      sql`${t.scopes} <@ ARRAY['read']::text[] AND cardinality(${t.scopes}) > 0`,
    ),
  ],
);
