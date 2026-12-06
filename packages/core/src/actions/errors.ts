import type { ActionErrorCode } from './schemas.js';

/**
 * Expected action failure. Thrown inside the action transaction so it rolls back, then turned
 * into an `ActionFailure` by `runAction`. Never escapes core.
 */
export class ActionError extends Error {
  readonly code: ActionErrorCode;
  readonly details: unknown;

  constructor(code: ActionErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'ActionError';
    this.code = code;
    this.details = details;
  }
}

/** Same code and message whether the object is missing or hidden (C-02: don't leak existence). */
export const notFound = (): ActionError => new ActionError('NOT_FOUND', 'Not found');
