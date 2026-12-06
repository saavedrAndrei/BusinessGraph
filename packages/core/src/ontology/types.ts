// SPEC §4 C-01 and C-06 as Zod schemas. These are the API shapes; DB-only columns
// (org_id on phase, lane and item) are deliberately absent.
import { z } from 'zod';

const id = z.uuid();
const timestamp = z.iso.datetime();

export const Stage = z.enum(['next', 'now', 'done']);
export type Stage = z.infer<typeof Stage>;

export const ActorKind = z.enum(['person', 'agent']);
export type ActorKind = z.infer<typeof ActorKind>;

export const Freshness = z.enum(['fresh', 'stale']);
export type Freshness = z.infer<typeof Freshness>;

export const ActionName = z.enum(['item.create', 'item.rename', 'item.move', 'item.delete']);
export type ActionName = z.infer<typeof ActionName>;

/** ARCHITECTURE §3 ProjectMember.role; drives read policy. */
export const ProjectRole = z.enum(['member', 'lead']);
export type ProjectRole = z.infer<typeof ProjectRole>;

export const Actor = z.strictObject({
  id,
  orgId: id,
  kind: ActorKind,
  displayName: z.string(),
  ownerActorId: id.nullable(),
});
export type Actor = z.infer<typeof Actor>;

export const Project = z.strictObject({ id, orgId: id, name: z.string() });
export type Project = z.infer<typeof Project>;

export const Phase = z.strictObject({
  id,
  projectId: id,
  name: z.string(),
  ordinal: z.int().min(1),
});
export type Phase = z.infer<typeof Phase>;

export const Lane = z.strictObject({
  id,
  projectId: id,
  actorId: id,
  parentLaneId: id.nullable(),
  lastUpdatedAt: timestamp,
});
export type Lane = z.infer<typeof Lane>;

export const Item = z.strictObject({
  id,
  laneId: id,
  phaseId: id,
  title: z.string(),
  stage: Stage,
  position: z.int(),
  version: z.int(),
  createdAt: timestamp,
  updatedAt: timestamp,
  /**
   * Derived, never stored. When `stage = 'done'`, it is the `occurredAt` of the latest event
   * for this item where `payload.after.stage = 'done'` AND (`payload.before` is null OR
   * `payload.before.stage <> 'done'`), i.e. the latest move into done. Renaming a done item
   * does not move it. Null otherwise. Computed by the read layer (T-007).
   */
  doneAt: timestamp.nullable(),
});
export type Item = z.infer<typeof Item>;

// Partial<Item> with exact optional keys (a present key never holds undefined), matching C-01
// under `exactOptionalPropertyTypes`.
const s = Item.shape;
const ItemPatch = z.strictObject({
  id: s.id.exactOptional(),
  laneId: s.laneId.exactOptional(),
  phaseId: s.phaseId.exactOptional(),
  title: s.title.exactOptional(),
  stage: s.stage.exactOptional(),
  position: s.position.exactOptional(),
  version: s.version.exactOptional(),
  createdAt: s.createdAt.exactOptional(),
  updatedAt: s.updatedAt.exactOptional(),
  doneAt: s.doneAt.exactOptional(),
});

/** C-06: before/after hold only changed fields plus id, stage, title. */
export const EventPayload = z.strictObject({
  before: ItemPatch.nullable(),
  after: ItemPatch.nullable(),
});
export type EventPayload = z.infer<typeof EventPayload>;

export const Event = z.strictObject({
  seq: z.int().positive(),
  id,
  orgId: id,
  occurredAt: timestamp,
  actorId: id,
  action: ActionName,
  objectType: z.literal('item'),
  objectId: id,
  payload: EventPayload,
});
export type Event = z.infer<typeof Event>;
