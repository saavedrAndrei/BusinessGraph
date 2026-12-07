import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from './api/client.js';
import {
  CONFLICT_TEXT,
  needsRefresh,
  SAVE_FAILED_TEXT,
  saveErrorText,
  TITLE_ERROR,
  validateTitle,
} from './editing.js';

describe('validateTitle', () => {
  it('accepts 1 to 200 characters after trimming', () => {
    expect(validateTitle('Validate berth IDs')).toBeNull();
    expect(validateTitle('  x  ')).toBeNull();
    expect(validateTitle(` ${'x'.repeat(200)} `)).toBeNull();
  });
  it('rejects empty, blank and over-long titles', () => {
    expect(validateTitle('')).toBe(TITLE_ERROR);
    expect(validateTitle('   ')).toBe(TITLE_ERROR);
    expect(validateTitle('x'.repeat(201))).toBe(TITLE_ERROR);
  });
});

describe('saveErrorText', () => {
  it('409 → the conflict message, and the board must refresh', () => {
    const err = new ApiError(409, 'VERSION_CONFLICT', 'Version mismatch');
    expect(saveErrorText(err)).toBe(CONFLICT_TEXT);
    expect(needsRefresh(err)).toBe(true);
  });
  it('5xx and network failures → "Couldn\'t save, try again", no refresh needed', () => {
    for (const err of [new ApiError(500, 'INTERNAL', 'boom'), new NetworkError('down')]) {
      expect(saveErrorText(err)).toBe(SAVE_FAILED_TEXT);
      expect(needsRefresh(err)).toBe(false);
    }
  });
  it('422 shows the server message', () => {
    const err = new ApiError(422, 'RULE_VIOLATION', 'Done items cannot be deleted', {
      rule: 'done_items_cannot_be_deleted',
    });
    expect(saveErrorText(err)).toBe('Done items cannot be deleted');
    expect(needsRefresh(err)).toBe(true);
  });
  it('400 on the title field → the title rule', () => {
    const err = new ApiError(400, 'VALIDATION_FAILED', 'Invalid input', { title: ['Too long'] });
    expect(saveErrorText(err)).toBe(TITLE_ERROR);
  });
  it('unmapped 4xx → generic message, never the raw server text (security L1)', () => {
    expect(saveErrorText(new ApiError(429, 'RATE_LIMITED', 'raw server text'))).toBe(
      SAVE_FAILED_TEXT,
    );
  });
  it('403 and 404 explain without leaking details', () => {
    expect(saveErrorText(new ApiError(403, 'FORBIDDEN', 'x'))).toBe("You can't change this item.");
    expect(saveErrorText(new ApiError(404, 'NOT_FOUND', 'x'))).toBe('This item no longer exists.');
  });
});
