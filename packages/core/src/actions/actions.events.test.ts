// AC5 / C-06 payload shapes as pure checks (no DB). That each action stores exactly one event
// with these payloads, atomically, is tested in actions.golden.test.ts.
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '../ids.js';
import { EventPayload } from '../ontology/types.js';
import {
  createPayload,
  deletePayload,
  type ItemRecord,
  movePayload,
  renamePayload,
} from './payloads.js';

const t0 = new Date('2026-12-06T12:00:00.000Z');
const t1 = new Date('2026-12-06T12:00:01.000Z');
const base: ItemRecord = {
  id: uuidv7(),
  laneId: uuidv7(),
  phaseId: uuidv7(),
  title: 'Backfill 2025 shipments',
  stage: 'now',
  position: 2,
  version: 4,
  createdAt: t0,
  updatedAt: t0,
};
const { id } = base;

describe('C-06 payloads: changed fields plus id, stage, title', () => {
  it('create: before null, after the full stored item (no doneAt)', () => {
    expect(createPayload(base)).toEqual({
      before: null,
      after: {
        id,
        laneId: base.laneId,
        phaseId: base.phaseId,
        title: 'Backfill 2025 shipments',
        stage: 'now',
        position: 2,
        version: 4,
        createdAt: t0.toISOString(),
        updatedAt: t0.toISOString(),
      },
    });
  });

  it('rename: title, version, updatedAt (plus id, stage)', () => {
    const after = { ...base, title: 'Backfill 2024 shipments', version: 5, updatedAt: t1 };
    expect(renamePayload(base, after)).toEqual({
      before: {
        id,
        stage: 'now',
        title: 'Backfill 2025 shipments',
        version: 4,
        updatedAt: t0.toISOString(),
      },
      after: {
        id,
        stage: 'now',
        title: 'Backfill 2024 shipments',
        version: 5,
        updatedAt: t1.toISOString(),
      },
    });
  });

  it('move: stage, position, version, updatedAt (plus id, title)', () => {
    const after = { ...base, stage: 'done' as const, position: 0, version: 5, updatedAt: t1 };
    expect(movePayload(base, after)).toEqual({
      before: {
        id,
        stage: 'now',
        title: base.title,
        position: 2,
        version: 4,
        updatedAt: t0.toISOString(),
      },
      after: {
        id,
        stage: 'done',
        title: base.title,
        position: 0,
        version: 5,
        updatedAt: t1.toISOString(),
      },
    });
  });

  it('delete: before the full stored item, after null', () => {
    const p = deletePayload(base);
    expect(p.after).toBeNull();
    expect(p.before).toEqual(createPayload(base).after);
  });

  it('every payload passes the C-06 EventPayload schema and never carries doneAt', () => {
    const after = { ...base, stage: 'done' as const, version: 5, updatedAt: t1 };
    for (const p of [
      createPayload(base),
      renamePayload(base, after),
      movePayload(base, after),
      deletePayload(base),
    ]) {
      expect(EventPayload.safeParse(p).success).toBe(true);
      expect(JSON.stringify(p)).not.toContain('doneAt');
    }
  });
});
