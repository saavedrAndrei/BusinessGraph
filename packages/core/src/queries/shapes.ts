// C-03 read shapes as strict Zod schemas (DB-free). Strict objects reject any extra field, so
// no per-person count, score or ranking can slip into a response (SPEC §5 privacy).
import { z } from 'zod';
import { Actor, Event, Freshness, Item, Lane, Phase, Project } from '../ontology/types.js';

export const StageItems = z.strictObject({
  done: z.array(Item),
  now: z.array(Item),
  next: z.array(Item),
});
export type StageItems = z.infer<typeof StageItems>;

/** `GET /api/lanes/:laneId` and one entry of `Board.lanes`. */
export const LaneViewSchema = z.strictObject({
  lane: Lane,
  actor: Actor,
  freshness: Freshness,
  items: StageItems,
});
export type LaneView = z.infer<typeof LaneViewSchema>;

export const BoardSchema = z.strictObject({
  project: Project,
  phases: z.array(Phase),
  generatedAt: z.iso.datetime(),
  staleAfterDays: z.number(),
  lanes: z.array(LaneViewSchema),
});
export type Board = z.infer<typeof BoardSchema>;

export const ProjectListSchema = z.strictObject({ projects: z.array(Project) });
export type ProjectList = z.infer<typeof ProjectListSchema>;

export const ItemHistorySchema = z.strictObject({
  item: Item.nullable(),
  events: z.array(Event),
});
export type ItemHistory = z.infer<typeof ItemHistorySchema>;
