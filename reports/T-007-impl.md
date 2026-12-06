# T-007 implementation report (round 1)

- Agent: implementer · Branch: t007-read-queries · Date: 2026-12-06
- Status: done

## Plan
(Same as the ticket's Plan section, written before code. No change, except the bench file also went into `TIMING_FILES`, as the brief allows.)
- Files: new `packages/core/src/queries/{index,shapes,freshness,queries}.ts`; new `src/policy/read-policy.ts` (reuses `isProjectMember`); `src/actions/done-at.ts` (batch form only); tests in `src/queries/`; one `./queries` export in `packages/core/package.json`; bench file added to `TIMING_FILES`.
- Approach: `QueryContext { db, clock, staleAfterDays = 3 }`. Queries return `{ ok: true, result } | { ok: false, error }` and never throw. The read policy re-reads the caller from the DB, maps an agent to its owner (a person in the same org), then checks project membership (D-016). Missing, hidden and malformed ids all give the same `NOT_FOUND`. The board uses a fixed number of queries and one batch doneAt query. `deriveDoneAtMany` holds the rule and `deriveDoneAt` delegates to it. Stale iff `now − lastUpdatedAt > staleAfterDays × 24 h`. History authorizes through the item row, or for a deleted item through its create event's `payload.after.laneId`.
- Tests first: a fixture built with runAction (C-07 shape), GC-01/02/03/08/10, policy, the freshness boundary, batch vs single doneAt, deleted-item history, strict shape parsing, and a p95 bench.

## Done
- **`@cg/core/queries`**: `listProjects`, `getBoard`, `getLane` and `getItemHistory` return exactly the C-03 shapes. Strict Zod schemas in `shapes.ts` reject extra fields, and the tests parse every response with them, so no counts, scores or rankings can appear.
- **Read policy** (`src/policy/read-policy.ts`):
  - `resolveReader` re-reads the caller row (id + org). `kind` and `ownerActorId` come from the DB, never from the passed object.
  - An agent resolves to its owner, who must be a person in the same org.
  - `canReadProject` = same org + `isProjectMember` (reused from the write policy).
  - An unresolvable caller gets `listProjects → { projects: [] }` and `NOT_FOUND` on everything else.
- **Board**:
  - About 7 queries regardless of size: reader (2 for agents), project, membership, phases, member lanes joined with actors, items, and one batch doneAt.
  - Lanes = lanes joined with `project_member`, so every member with a lane appears, even when empty.
  - Lanes are sorted by `actor.displayName` with `Intl.Collator('en')`, ties broken by id. Sorting in JS keeps the order the same across PGlite and Neon collations.
  - Items are ordered by `position` (then id) within each stage. Phases are ordered by `ordinal`. `generatedAt` and freshness come from one clock read.
  - The `phaseId` filter removes items only. A malformed `phaseId` gives `VALIDATION_FAILED`. A well-formed id that isn't in this project gives all lanes with empty items (leaks nothing).
- **Freshness**: `stale` iff `now − lastUpdatedAt` is **strictly greater than** `staleAfterDays × 24 h`. Exactly 3 days is `fresh`, 3 days + 1 ms is `stale`, and a future timestamp is `fresh`. Tested at the boundary.
- **doneAt**: `deriveDoneAtMany(db, targets)` is one `DISTINCT ON (object_id) … ORDER BY object_id, seq DESC` query with the same predicates as before. `deriveDoneAt` is now its single-item form. A test checks that both forms agree for every item, including:
  - a done item renamed after the move (doneAt stays at the move)
  - an item moved done → now → done (latest move wins)
  - a non-done item (null)
- **History**:
  - For a live item, authorization goes through `item.lane_id`.
  - For a deleted item, it goes through the earliest `item.create` event's `payload.after.laneId`, which must be a valid UUID → lane → project.
  - Events are filtered to the lane's org and ordered by `seq`. A deleted item returns `{ item: null, events }`.
  - A non-member asking about a deleted item in a hidden project gets the same `NOT_FOUND` as for a random id.

## Files changed
- `packages/core/src/queries/index.ts`, `queries.ts`, `shapes.ts`, `freshness.ts` (new)
- `packages/core/src/policy/read-policy.ts` (new)
- `packages/core/src/actions/done-at.ts` (batch form; `deriveDoneAt` delegates)
- `packages/core/src/queries/queries.fixture.test.ts`, `queries.test.ts`, `queries.bench.test.ts` (new)
- `packages/core/package.json` (one `./queries` export)
- `packages/core/vitest.config.ts` (bench added to `TIMING_FILES`)
- `tickets/T-007-read-queries.md` (Plan), `docs/LEARNINGS.md` (L-016)

## Interfaces created or changed
- `@cg/core/queries`:
  - `listProjects(ctx, actor)`
  - `getBoard(ctx, actor, projectId, { phaseId? })`
  - `getLane(ctx, actor, laneId)`
  - `getItemHistory(ctx, actor, itemId)`
  - Every function returns `QueryResult<T> = { ok: true, result } | { ok: false, error: { code: 'NOT_FOUND' | 'VALIDATION_FAILED' | 'INTERNAL', message } }`.
  - `QueryContext { db, clock, staleAfterDays?, onInternalError? }`.
  - Also exported: `STALE_AFTER_DAYS`, `freshnessOf`, `BoardSchema`, `LaneViewSchema`, `ProjectListSchema`, `ItemHistorySchema` (+ types), `resolveReader`, `canReadProject`.
- `deriveDoneAtMany(db, targets) → Map<id, string | null>` in `src/actions/done-at.ts`. It isn't re-exported from `@cg/core/actions`, to avoid editing other action files.
- For T-008: map `NOT_FOUND → 404`, `VALIDATION_FAILED → 400`, `INTERNAL → 500`. Read `STALE_AFTER_DAYS` from env into `ctx.staleAfterDays`.

## Deviations from spec
- None to contracts. Small details the spec leaves open:
  1. A malformed `phaseId` gives `VALIDATION_FAILED`. A well-formed id from another or a missing phase gives all lanes with empty items.
  2. A member without a lane row can't appear: C-01 `Lane` needs an id, and actions/seed create one lane per member.
  3. History of a deleted item that has no create event (only possible for rows inserted outside actions) gives `NOT_FOUND`.

## Self-verification
| Check | Command | Result (pasted output summary) |
|---|---|---|
| verify.sh | `scripts/verify.sh` | `verify: OK`: typecheck ok, lint + prettier ok, core 17 files / 126 passed, 2 skipped (pre-existing); api 67 passed; mcp 2 passed; build ok; e2e 1 passed |
| Ticket checks | `npm test -w packages/core -- queries` | 3 files, 30 passed (includes GC-01, GC-02, GC-03, GC-08, GC-10 core-level, named in the test titles) |
| Benchmark | `npm test -w packages/core -- queries.bench --silent=false` | `board p95=3.4ms (runs=30)` on a C-07-sized fixture (5 people, 2 projects, 17 items, ~30 events) |

## Open issues
- The fixture is built in the tests because T-006 isn't merged yet. The golden runner (T-013) should re-run GC-01/02/03/08/10 against the real seed.
- The vitest default reporter hides `console.log` from passing tests. Pass `--silent=false` to see the p95 line.

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)
- L-016: the first `verify.sh` failed on 4 type-aware lint errors. Fixed without disabling rules.

## Cost
- see ledger
