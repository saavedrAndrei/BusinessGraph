# T-007 review report (round 1, CODE mode)

- Agent: reviewer (fresh context: read only the ticket, spec sections and the diff) · Date: 2026-12-07
- Verdict: **NO BLOCKERS**

## Summary
The read layer returns C-03 shapes, enforces D-016 (missing, hidden and malformed ids all give the same `NOT_FOUND`), and re-reads the caller from the DB (an agent resolves to its owner). `getBoard` makes a fixed number of queries and has no N+1. `scripts/verify.sh` passed on this branch (core 130 passed / 2 skipped; the 2 skips are the existing `TEST_DATABASE_URL` Postgres suites, not this ticket's). No blockers or majors. The minor findings below are mostly hand-offs for T-008/T-009 and invariants to write down.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | packages/core/src/queries/queries.ts:182-193 | "Every member's lane even if empty" rests on an unstated invariant: each `project_member` has a `lane` row. The board inner-joins `lane → project_member`, so a member without a lane row is silently left off the board. No test covers a member who has no lane. | Write the invariant down (seed/actions create a lane for every membership, T-006), or LEFT JOIN from `project_member` and fail loudly or skip in a visible way. Add a test once the seed exists. |
| 2 | minor | packages/core/src/queries/queries.ts:269-293 vs 227-238 | Inconsistent visibility. `getLane` and `getBoard` only show lanes whose owner is still a project member (join on `project_member`). `getItemHistory` authorizes through the lane's project only. So the history of an item in a former member's lane is readable while its lane gives `NOT_FOUND`. This leaks nothing across projects, but the rules differ. | Choose one rule. Either also require lane-owner membership in history, or note in the impl report that history is project-scoped on purpose. |
| 3 | minor | packages/core/src/queries/queries.ts:139-144 vs policy/read-policy.ts:47-54 | "Projects visible to reader" exists twice: `listProjects` joins `project_member` inline, while board/lane/history use `canReadProject → isProjectMember`. Today they agree (both check member + same org), but they can drift. | Move a `visibleProjectIds(db, reader)` (or the list query) into `read-policy.ts` so membership logic lives only in the policy module. |
| 4 | minor | packages/core/src/queries/queries.ts:22-28, 170 | `staleAfterDays` is not validated. T-008 will read it from env, so `NaN` or a negative value would quietly make every lane fresh (or stale), and `Board.staleAfterDays` would serialize as `null` for NaN. | In T-008 (or here), parse env with Zod as a positive integer. A default-plus-guard in `getBoard`/`getLane` is cheap. |
| 5 | minor | packages/core/src/queries/index.ts:2 · SPEC C-05 `get_lane` | MCP `get_lane` takes `{ projectId, personName }`, but core only offers `getLane(laneId)`. If T-009 writes its own lane lookup by name, it adds a second read path that GC-11 parity could miss. | Tell T-009 to derive `get_lane` from `getBoard(...).lanes` (case-insensitive exact `actor.displayName`) or `getLane` after resolving the lane through core, not raw SQL. |
| 6 | minor | packages/core/package.json:22-26 · docs/LEARNINGS.md:120 | Merge risk with T-006: if T-006 adds a `./seed` export next to this one, the `exports` hunk conflicts; the `L-016` number may collide with T-006's LEARNINGS entry. Both are trivial textual conflicts. | Coordinator: merge one, then rebase the other. Renumber the LEARNINGS entry if it collides. |

## Specific checks requested
- **C-03 shapes:** `shapes.ts` uses strict Zod objects matching C-03 exactly (Board: project, phases, generatedAt, staleAfterDays, lanes{lane, actor, freshness, items{done,now,next}}; history `{item|null, events}`; `{projects}`). Mappers `toLane`/`toActor`/`toItem` emit exactly the C-01 fields (no `orgId` on Lane, as C-01 requires). Tests strict-parse every shape. ✔
- **done-at.ts:** one rule definition. `deriveDoneAt` delegates to `deriveDoneAtMany` (same WHERE, `DISTINCT ON object_id ORDER BY object_id, seq DESC`, equivalent to the old `ORDER BY seq DESC LIMIT 1`). T-004 callers are unchanged and the actions suite passes. A test compares batch with single, including renamed done items and items moved out of and back into done. ✔
- **Query count / p95:** `getBoard` = reader (1–2) + project (1) + membership (1) + phases (1) + lanes⋈members⋈actors (1) + items (1) + doneAt batch (1) = 7–8 queries, independent of lane and item count. Sorting in JS is O(n log n). At ~50 lanes the cost grows only in row volume and the size of the `IN` list, so the bound holds. The bench runs C-07 size, 3 warmups plus 30 runs, isolated in `TIMING_FILES`. On PGlite it is a smoke bound, not a production latency claim. ✔
- **Freshness / clock:** `freshnessOf` is strict (`> days × 24h`; exactly 3 days is fresh), with boundary tests at ±1 ms. The clock is read once per query and used for both `generatedAt` and freshness. ✔
- **Read vs write policy:** `resolveReader` re-reads kind, org and owner from the DB and reuses `isProjectMember`; spoofed kind, org and unknown actors are tested. Only one duplication remains (finding 3).
- **Gap decisions documented for T-008** (impl report, "Deviations from spec"): malformed `phaseId` → `VALIDATION_FAILED`, checked before auth, which does not depend on whether the project exists, so nothing leaks. Unknown or foreign `phaseId` → all lanes with empty items. A deleted item with no create event → `NOT_FOUND`. The error-code → HTTP mapping is listed. ✔

## Checks
- [x] Matches the ticket's acceptance criteria and contracts (C-03, D-016, GC-01/02/03/08/10 at core level)
- [x] Plan vs. what was built: matches the ticket Plan
- [x] No out-of-scope changes (no HTTP/UI; the `done-at.ts` refactor is in the plan)
- [x] No weakened or deleted tests (the vitest config only adds the bench to `TIMING_FILES`)
- [x] Error, empty and permission states handled (NOT_FOUND parity, empty lanes, INTERNAL without leaking details)
- [x] No secrets, real names or client data (fictional C-07 fixture)

## Cost
- see ledger
