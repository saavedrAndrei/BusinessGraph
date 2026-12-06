// AC3 input rules as pure schema checks (no DB). runAction maps a failed parse to
// VALIDATION_FAILED with these field errors; that mapping and the DB-backed rules are tested in
// actions.golden.test.ts.
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '../ids.js';
import {
  ActionInputSchemas,
  ItemCreateInput,
  ItemDeleteInput,
  ItemMoveInput,
  ItemRenameInput,
  ItemTitle,
} from './schemas.js';

const id = uuidv7();

describe('title: trimmed, 1–200 characters', () => {
  it('trims', () => {
    expect(ItemTitle.parse('  Run Phase 2 kickoff  ')).toBe('Run Phase 2 kickoff');
  });

  it.each([[''], ['   '], ['x'.repeat(201)], [42], [null]])('rejects %j', (title) => {
    expect(ItemTitle.safeParse(title).success).toBe(false);
  });

  it('accepts exactly 200 characters (after trimming)', () => {
    expect(ItemTitle.safeParse('x'.repeat(200)).success).toBe(true);
    expect(ItemTitle.safeParse(` ${'x'.repeat(200)} `).success).toBe(true);
  });
});

describe('action input schemas', () => {
  it('accept the C-02 inputs', () => {
    expect(
      ItemCreateInput.safeParse({ laneId: id, phaseId: id, title: 't', stage: 'next' }).success,
    ).toBe(true);
    expect(ItemRenameInput.safeParse({ itemId: id, title: 't', version: 1 }).success).toBe(true);
    expect(ItemMoveInput.safeParse({ itemId: id, toStage: 'done', version: 3 }).success).toBe(true);
    expect(ItemDeleteInput.safeParse({ itemId: id, version: 1 }).success).toBe(true);
  });

  it.each([
    ['unknown key', { itemId: id, toStage: 'done', version: 1, extra: 1 }],
    ['bad stage', { itemId: id, toStage: 'later', version: 1 }],
    ['malformed uuid', { itemId: 'not-a-uuid', toStage: 'done', version: 1 }],
    ['version 0', { itemId: id, toStage: 'done', version: 0 }],
    ['version 1.5', { itemId: id, toStage: 'done', version: 1.5 }],
    ['version as string', { itemId: id, toStage: 'done', version: '1' }],
    ['missing version', { itemId: id, toStage: 'done' }],
    ['not an object', 'move it'],
  ])('item.move rejects %s', (_label, input) => {
    expect(ItemMoveInput.safeParse(input).success).toBe(false);
  });

  it('the registry has exactly the four C-06 action names', () => {
    expect(Object.keys(ActionInputSchemas).sort()).toEqual([
      'item.create',
      'item.delete',
      'item.move',
      'item.rename',
    ]);
  });
});
