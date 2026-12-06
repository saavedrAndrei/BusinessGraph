// C-02 error body. T-008 may move this to a shared module.
// `RATE_LIMITED` (429) is a T-005 addition to the C-02 code table (see reports/T-005-impl.md).
export type ErrorCode =
  'VALIDATION_FAILED' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'RATE_LIMITED' | 'INTERNAL';

export interface ErrorBody {
  ok: false;
  error: { code: ErrorCode; message: string; details?: unknown };
}

export function errorBody(code: ErrorCode, message: string, details?: unknown): ErrorBody {
  return details === undefined
    ? { ok: false, error: { code, message } }
    : { ok: false, error: { code, message, details } };
}
