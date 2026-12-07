// C-05 tool errors: `isError: true` with `{ code, message }` using C-02 codes. Messages are fixed
// per code; API messages and details are never passed through, so no user text (titles) or
// token can reach an error.
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VERSION_CONFLICT',
  'RULE_VIOLATION',
  'RATE_LIMITED',
  'INTERNAL',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_FAILED: 'The request was rejected as invalid.',
  UNAUTHENTICATED: 'The agent token is missing, invalid or revoked.',
  FORBIDDEN: 'This agent is not allowed to do that.',
  NOT_FOUND: 'Not found, or not visible to this agent.',
  VERSION_CONFLICT: 'The object changed since it was read.',
  RULE_VIOLATION: 'A business rule blocked the request.',
  RATE_LIMITED: 'Too many requests. Try again later.',
  INTERNAL: 'Company Graph API unavailable or returned an unexpected response.',
};

const STATUS_CODES: Record<number, ErrorCode> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'VERSION_CONFLICT',
  422: 'RULE_VIOLATION',
  429: 'RATE_LIMITED',
};

export class ToolError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode) {
    super(ERROR_MESSAGES[code]);
    this.name = 'ToolError';
    this.code = code;
  }
}

function isErrorCode(v: unknown): v is ErrorCode {
  return typeof v === 'string' && (ERROR_CODES as readonly string[]).includes(v);
}

/** Code for a non-2xx API response: the C-02 envelope code if valid, else from the status. */
export function codeFromResponse(status: number, body: unknown): ErrorCode {
  if (typeof body === 'object' && body !== null && 'error' in body) {
    const err = body.error;
    if (typeof err === 'object' && err !== null && 'code' in err && isErrorCode(err.code)) {
      return err.code;
    }
  }
  return STATUS_CODES[status] ?? 'INTERNAL';
}

export function errorResult(code: ErrorCode): CallToolResult {
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify({ code, message: ERROR_MESSAGES[code] }) }],
  };
}
