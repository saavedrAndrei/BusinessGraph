// C-04: 10 failed passcode attempts per IP per 10 min → 429.
//
// Sliding window of failure timestamps per key, in process memory. CAVEAT (accepted for R1,
// plan review Q2): on serverless every warm instance has its own map, so the effective limit
// is 10 × <number of warm instances>, and it resets on cold start. A durable limiter needs a
// table (schema change). Acceptable because the passcode only unlocks fictional data.
//
// Rejected (429) requests are not recorded, so a lockout doesn't extend itself. A success
// does not reset the counter: otherwise anyone sharing a NAT with a real user would get fresh
// attempts every time that user signed in.

export interface FailureLimiter {
  /** `retryAfterS` = whole seconds until the oldest counted failure leaves the window. */
  check(key: string): { limited: false } | { limited: true; retryAfterS: number };
  recordFailure(key: string): void;
  /** Number of tracked keys (tests). */
  size(): number;
}

export function createFailureLimiter(opts: {
  max: number;
  windowMs: number;
  now: () => Date;
  maxKeys?: number;
}): FailureLimiter {
  const maxKeys = opts.maxKeys ?? 10_000;
  const store = new Map<string, number[]>();

  function live(key: string, nowMs: number): number[] {
    const list = store.get(key);
    if (!list) return [];
    const kept = list.filter((t) => t > nowMs - opts.windowMs);
    if (kept.length === 0) store.delete(key);
    else store.set(key, kept);
    return kept;
  }

  return {
    check(key) {
      const nowMs = opts.now().getTime();
      const kept = live(key, nowMs);
      const oldest = kept[0];
      if (kept.length < opts.max || oldest === undefined) return { limited: false };
      const retryAfterS = Math.max(1, Math.ceil((oldest + opts.windowMs - nowMs) / 1000));
      return { limited: true, retryAfterS };
    },
    recordFailure(key) {
      const nowMs = opts.now().getTime();
      const kept = live(key, nowMs);
      store.delete(key); // re-insert at the end: Map order = least recently failed first
      if (store.size >= maxKeys) {
        const first = store.keys().next();
        if (!first.done) store.delete(first.value);
      }
      store.set(key, [...kept, nowMs]);
    },
    size: () => store.size,
  };
}
