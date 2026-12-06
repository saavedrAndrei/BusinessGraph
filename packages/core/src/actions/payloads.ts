// C-06 event payloads: changed fields plus id, stage and title. `version` and `updatedAt`
// change on every write, so they are included (plan review Q4). Timestamps are ISO strings.
// `doneAt` never appears: it is derived (see done-at.ts). Pure, no DB access.
import type { EventPayload, Stage } from '../ontology/types.js';

/** A stored item row (DB column values, before conversion to the C-01 API shape). */
export interface ItemRecord {
  id: string;
  laneId: string;
  phaseId: string;
  title: string;
  stage: Stage;
  position: number;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

function full(r: ItemRecord) {
  return {
    id: r.id,
    laneId: r.laneId,
    phaseId: r.phaseId,
    title: r.title,
    stage: r.stage,
    position: r.position,
    version: r.version,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function renamed(r: ItemRecord) {
  return {
    id: r.id,
    stage: r.stage,
    title: r.title,
    version: r.version,
    updatedAt: r.updatedAt.toISOString(),
  };
}

function moved(r: ItemRecord) {
  return { ...renamed(r), position: r.position };
}

export const createPayload = (created: ItemRecord): EventPayload => ({
  before: null,
  after: full(created),
});

export const renamePayload = (before: ItemRecord, after: ItemRecord): EventPayload => ({
  before: renamed(before),
  after: renamed(after),
});

export const movePayload = (before: ItemRecord, after: ItemRecord): EventPayload => ({
  before: moved(before),
  after: moved(after),
});

export const deletePayload = (deleted: ItemRecord): EventPayload => ({
  before: full(deleted),
  after: null,
});
