import { describe, expect, expectTypeOf, it } from 'vitest';
import { uuidv7 } from '../ids.js';
import {
  Actor,
  ActorKind,
  ActionName,
  Event,
  Freshness,
  Item,
  Lane,
  Phase,
  Project,
  ProjectRole,
  Stage,
} from './types.js';

// C-01 written out literally. If the Zod schemas drift from the contract, typecheck fails.
type ExpectedStage = 'next' | 'now' | 'done';
type ExpectedActorKind = 'person' | 'agent';
type ExpectedFreshness = 'fresh' | 'stale';
type ExpectedActionName = 'item.create' | 'item.rename' | 'item.move' | 'item.delete';
interface ExpectedActor {
  id: string;
  orgId: string;
  kind: ExpectedActorKind;
  displayName: string;
  ownerActorId: string | null;
}
interface ExpectedProject {
  id: string;
  orgId: string;
  name: string;
}
interface ExpectedPhase {
  id: string;
  projectId: string;
  name: string;
  ordinal: number;
}
interface ExpectedLane {
  id: string;
  projectId: string;
  actorId: string;
  parentLaneId: string | null;
  lastUpdatedAt: string;
}
interface ExpectedItem {
  id: string;
  laneId: string;
  phaseId: string;
  title: string;
  stage: ExpectedStage;
  position: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  doneAt: string | null;
}
interface ExpectedEvent {
  seq: number;
  id: string;
  orgId: string;
  occurredAt: string;
  actorId: string;
  action: ExpectedActionName;
  objectType: 'item';
  objectId: string;
  payload: { before: Partial<ExpectedItem> | null; after: Partial<ExpectedItem> | null };
}

describe('ontology types match C-01', () => {
  it('has exactly the C-01 TypeScript shapes', () => {
    expectTypeOf<Stage>().toEqualTypeOf<ExpectedStage>();
    expectTypeOf<ActorKind>().toEqualTypeOf<ExpectedActorKind>();
    expectTypeOf<Freshness>().toEqualTypeOf<ExpectedFreshness>();
    expectTypeOf<ActionName>().toEqualTypeOf<ExpectedActionName>();
    expectTypeOf<ProjectRole>().toEqualTypeOf<'member' | 'lead'>();
    expectTypeOf<Actor>().toEqualTypeOf<ExpectedActor>();
    expectTypeOf<Project>().toEqualTypeOf<ExpectedProject>();
    expectTypeOf<Phase>().toEqualTypeOf<ExpectedPhase>();
    expectTypeOf<Lane>().toEqualTypeOf<ExpectedLane>();
    expectTypeOf<Item>().toEqualTypeOf<ExpectedItem>();
    expectTypeOf<Event>().toEqualTypeOf<ExpectedEvent>();
  });
});

const ts = '2026-12-06T10:00:00.000Z';
const item: ExpectedItem = {
  id: uuidv7(),
  laneId: uuidv7(),
  phaseId: uuidv7(),
  title: 'Ingest shipment feed',
  stage: 'done',
  position: 0,
  version: 1,
  createdAt: ts,
  updatedAt: ts,
  doneAt: ts,
};

describe('ontology zod schemas parse C-01 fixtures', () => {
  it('accepts a valid object of each type', () => {
    const orgId = uuidv7();
    expect(
      Actor.parse({
        id: uuidv7(),
        orgId,
        kind: 'agent',
        displayName: 'Status Agent',
        ownerActorId: uuidv7(),
      }),
    ).toBeTruthy();
    expect(Project.parse({ id: uuidv7(), orgId, name: 'Harbor Ops Rollout' })).toBeTruthy();
    expect(
      Phase.parse({ id: uuidv7(), projectId: uuidv7(), name: 'Data foundation', ordinal: 1 }),
    ).toBeTruthy();
    expect(
      Lane.parse({
        id: uuidv7(),
        projectId: uuidv7(),
        actorId: uuidv7(),
        parentLaneId: null,
        lastUpdatedAt: ts,
      }),
    ).toBeTruthy();
    expect(Item.parse(item)).toEqual(item);
    expect(Item.parse({ ...item, stage: 'now', doneAt: null })).toBeTruthy();
    expect(
      Event.parse({
        seq: 1,
        id: uuidv7(),
        orgId,
        occurredAt: ts,
        actorId: uuidv7(),
        action: 'item.move',
        objectType: 'item',
        objectId: item.id,
        payload: {
          before: { id: item.id, stage: 'now', title: item.title },
          after: { id: item.id, stage: 'done', title: item.title },
        },
      }),
    ).toBeTruthy();
  });

  it('rejects values outside the contract', () => {
    expect(Item.safeParse({ ...item, stage: 'blocked' }).success).toBe(false);
    expect(Item.safeParse({ ...item, id: 'not-a-uuid' }).success).toBe(false);
    expect(Item.safeParse({ ...item, createdAt: '2026-12-06 10:00:00+00' }).success).toBe(false);
    expect(Item.safeParse({ ...item, orgId: uuidv7() }).success).toBe(false);
    const withoutDoneAt: Partial<ExpectedItem> = { ...item };
    delete withoutDoneAt.doneAt;
    expect(Item.safeParse(withoutDoneAt).success).toBe(false);
    expect(
      Phase.safeParse({ id: uuidv7(), projectId: uuidv7(), name: 'P', ordinal: 0 }).success,
    ).toBe(false);
    expect(
      Actor.safeParse({
        id: uuidv7(),
        orgId: uuidv7(),
        kind: 'robot',
        displayName: 'X',
        ownerActorId: null,
      }).success,
    ).toBe(false);
  });
});

describe('uuidv7', () => {
  it('produces RFC 9562 version 7 ids ordered by time', () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
    expect(a.slice(0, 13).replace('-', '')).toBe(
      (1_700_000_000_000).toString(16).padStart(12, '0'),
    );
    expect(Item.shape.id.safeParse(uuidv7()).success).toBe(true);
  });
});
