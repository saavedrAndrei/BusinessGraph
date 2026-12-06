import type { Freshness } from '../ontology/types.js';

/** SPEC §5 default for `STALE_AFTER_DAYS`. */
export const STALE_AFTER_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * SPEC glossary: stale iff `lastUpdatedAt` is MORE than `staleAfterDays` days before `now`.
 * Strict: exactly `staleAfterDays × 24 h` old is still fresh; one millisecond more is stale.
 * A timestamp in the future counts as fresh.
 */
export function freshnessOf(lastUpdatedAt: Date, now: Date, staleAfterDays: number): Freshness {
  return now.getTime() - lastUpdatedAt.getTime() > staleAfterDays * DAY_MS ? 'stale' : 'fresh';
}
