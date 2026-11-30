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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
