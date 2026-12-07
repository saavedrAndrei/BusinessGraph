// T-012: pure helpers for the owner's editing controls (no React, unit tested).
import { ApiError } from './api/client.js';

export const TITLE_MAX = 200;
export const TITLE_ERROR = `Title must be 1–${String(TITLE_MAX)} characters.`;
export const CONFLICT_TEXT = 'This item changed, try again';
export const SAVE_FAILED_TEXT = "Couldn't save, try again";

/** Same rule as the API (US-03): trimmed, 1–200 characters. Returns an error or null. */
export function validateTitle(raw: string): string | null {
  const t = raw.trim();
  return t.length === 0 || t.length > TITLE_MAX ? TITLE_ERROR : null;
}

/** True when the server rejected the title field itself (400 with `details.title`). */
export function isTitleError(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    err.code === 'VALIDATION_FAILED' &&
    typeof err.details === 'object' &&
    err.details !== null &&
    'title' in err.details
  );
}

/** True when the board may be out of date and must be refetched before another try. */
export function needsRefresh(err: unknown): boolean {
  return err instanceof ApiError && [403, 404, 409, 422].includes(err.status);
}

/** The message shown next to the control for a failed write. */
export function saveErrorText(err: unknown): string {
  if (!(err instanceof ApiError) || err.status >= 500) return SAVE_FAILED_TEXT;
  if (err.code === 'VERSION_CONFLICT') return CONFLICT_TEXT;
  if (isTitleError(err)) return TITLE_ERROR;
  if (err.status === 401) return 'Your session ended. Sign in again.';
  if (err.status === 404) return 'This item no longer exists.';
  if (err.status === 403) return "You can't change this item.";
  // 422 RULE_VIOLATION carries a C-02 message meant for the user; anything unmapped is generic.
  if (err.code === 'RULE_VIOLATION') return err.message;
  return SAVE_FAILED_TEXT;
}
