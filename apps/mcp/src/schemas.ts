// Zod schemas for what the API returns (C-03) and what each tool returns (C-05). Built from the
// pure-Zod `@cg/core` root (no DB code). They mirror `@cg/core/queries` shapes, which this app
// must not import because that subpath pulls in DB code.
import { z } from 'zod';
import { Actor, Event, Freshness, Item, Lane, Phase, Project } from '@cg/core';

function stageItems<T extends z.ZodType>(item: T) {
  return z.strictObject({ done: z.array(item), now: z.array(item), next: z.array(item) });
}

function laneView<T extends z.ZodType>(item: T) {
  return z.strictObject({
    lane: Lane,
    actor: Actor,
    freshness: Freshness,
    items: stageItems(item),
  });
}

function board<T extends z.ZodType>(item: T) {
  return z.strictObject({
    project: Project,
    phases: z.array(Phase),
    generatedAt: z.iso.datetime(),
    staleAfterDays: z.number(),
    lanes: z.array(laneView(item)),
  });
}

// API responses (C-03).
export const ApiProjectList = z.strictObject({ projects: z.array(Project) });
export const ApiBoard = board(Item);
export type ApiBoard = z.infer<typeof ApiBoard>;
export const ApiLaneView = laneView(Item);
export const ApiItemHistory = z.strictObject({ item: Item.nullable(), events: z.array(Event) });

// Tool outputs (C-05).
export const ListProjectsOutput = z.strictObject({
  projects: z.array(z.strictObject({ id: Project.shape.id, name: Project.shape.name })),
});

/** A board item with its owner's display name and its phase name inlined (C-05). */
export const BoardItem = Item.extend({ ownerName: z.string(), phaseName: z.string() });
export type BoardItem = z.infer<typeof BoardItem>;
export const BoardOutput = board(BoardItem);
export type BoardOutput = z.infer<typeof BoardOutput>;

export const LaneOutput = ApiLaneView;
export const ItemHistoryOutput = ApiItemHistory;
