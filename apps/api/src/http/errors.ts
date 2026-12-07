// C-02 error body and the one code → HTTP status map. Every route and middleware uses it.
// `RATE_LIMITED` (429) is a T-005 addition to the C-02 code table (see reports/T-005-impl.md).
import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export type ErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VERSION_CONFLICT'
  | 'RULE_VIOLATION'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export interface ErrorBody {
  ok: false;
  error: { code: ErrorCode; message: string; details?: unknown };
}

export const STATUS_BY_CODE = {
  VALIDATION_FAILED: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VERSION_CONFLICT: 409,
  RULE_VIOLATION: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
} as const satisfies Record<ErrorCode, ContentfulStatusCode>;

export function errorBody(code: ErrorCode, message: string, details?: unknown): ErrorBody {
  return details === undefined
    ? { ok: false, error: { code, message } }
    : { ok: false, error: { code, message, details } };
}

export const INTERNAL_BODY = errorBody('INTERNAL', 'Internal error');

/** INTERNAL always gets the same generic body, whatever the source said. */
export function jsonError(c: Context, code: ErrorCode, message: string, details?: unknown) {
  if (code === 'INTERNAL') return c.json(INTERNAL_BODY, 500);
  return c.json(errorBody(code, message, details), STATUS_BY_CODE[code]);
}

/** Only the error's name (plus SQLSTATE if present) ever reaches the log; never message or stack. */
export function nameOf(err: unknown): string {
  const name = err instanceof Error ? err.name : typeof err;
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? `${name}:${code}` : name;
}
