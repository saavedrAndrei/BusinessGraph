# T-007: Read queries: projects, board, lane, history, freshness

| Field | Value |
|---|---|
| Story | US-02, US-07, US-08 (data) |
| Contracts | C-03 shapes; D-016 |
| Depends on | T-004 |
| Risk | medium |
| Security-relevant | yes |
| Budget | $5 · max 3 rounds |
| Branch | t007-read-queries |

## Goal
`packages/core/queries` returns the C-03 shapes, filtered by read policy, so the API, web and MCP all project the same truth.

## Acceptance criteria
- [ ] `listProjects(actor)`, `getBoard(actor, projectId, { phaseId? })`, `getLane(actor, laneId)`, `getItemHistory(actor, itemId)` return exactly the C-03 shapes.
- [ ] Read policy: members see their projects; agents see what their owner sees; anything else → `NOT_FOUND` (D-016).
- [ ] Board: every member's lane even if empty, ordered by display name; items by position; `phaseId` filter keeps all lanes; `doneAt` derived from the latest move into done.
- [ ] Freshness `stale` when `lastUpdatedAt` older than `STALE_AFTER_DAYS` (default 3) relative to an injectable clock.
- [ ] History works for deleted items (item `null`, events present).
- [ ] Board query p95 < 300 ms on the seed (simple benchmark test).

## Golden cases that must pass
- GC-01, GC-02, GC-03, GC-08, GC-10 (core-level)

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm test -w packages/core -- queries
```

## Out of scope
- HTTP routes (T-008)
- UI

## Plan (written by the implementer before coding)
- Files to touch: new `packages/core/src/queries/{index,shapes,freshness,queries}.ts`; new `src/policy/read-policy.ts` (extends policy, reuses `isProjectMember`); `src/actions/done-at.ts` (batch form only); tests in `src/queries/`; one `./queries` export in `packages/core/package.json`; bench file added to `TIMING_FILES` in `vitest.config.ts`.
- Approach: `QueryContext { db, clock, staleAfterDays = 3 }`. Every query returns `{ ok: true, result } | { ok: false, error }` (never throws, like `runAction`). Read policy re-reads the caller from the DB; an agent resolves to its owner (a person in the same org); then project membership. Missing, hidden, malformed id → identical `NOT_FOUND`. Board = fixed number of queries (reader, project, phases, member lanes+actors, items, one batch doneAt) — no per-item queries. `deriveDoneAtMany` (one `DISTINCT ON` query) holds the rule; `deriveDoneAt` delegates to it. Stale iff `now − lastUpdatedAt > staleAfterDays × 24 h` (exactly 3 days = fresh). History authorizes via the live item row, or for deleted items via the create event's `payload.after.laneId`.
- Tests to write first: fixture built with `runAction` (C-07 shape: 4 Harbor members + Priya, agent owned by Ana); GC-01, GC-02, GC-03, GC-08, GC-10; policy (non-member/agent/spoofed actor/malformed id); freshness boundary; batch vs single doneAt incl. renamed done item; history of a deleted item; strict Zod parse of every shape; board p95 bench (≥20 runs).
- Plan review needed: no (medium risk; security review after) → reviewed by: n/a
