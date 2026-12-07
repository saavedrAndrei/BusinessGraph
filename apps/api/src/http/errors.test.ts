import { describe, expect, it } from 'vitest';
import { errorBody, nameOf, STATUS_BY_CODE } from './errors.js';

describe('C-02 error mapping', () => {
  it('maps every C-02 code to its HTTP status', () => {
    expect(STATUS_BY_CODE).toEqual({
      VALIDATION_FAILED: 400,
      UNAUTHENTICATED: 401,
      FORBIDDEN: 403,
      NOT_FOUND: 404,
      VERSION_CONFLICT: 409,
      RULE_VIOLATION: 422,
      RATE_LIMITED: 429,
      INTERNAL: 500,
    });
  });

  it('builds the error body, with details only when given', () => {
    expect(errorBody('NOT_FOUND', 'Not found')).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Not found' },
    });
    expect(errorBody('RULE_VIOLATION', 'x', { rule: 'r' }).error.details).toEqual({ rule: 'r' });
  });

  it('nameOf keeps only the name and a SQLSTATE, never the message', () => {
    const pg = Object.assign(new Error('insert "Secret title" failed'), { code: '23505' });
    expect(nameOf(pg)).toBe('Error:23505');
    expect(nameOf(new TypeError('Secret title'))).toBe('TypeError');
    expect(nameOf(Object.assign(new Error('m'), { code: 'not a sqlstate' }))).toBe('Error');
    expect(nameOf('Secret title')).toBe('string');
  });
});
