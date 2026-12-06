# T-004 implementation report (round 1, BUILD)

- Agent: implementer · Branch: t004-actions-policy-events · Date: 2026-12-06
- Status: done. Plan approved in `reports/T-004-review.md`; every finding (M1, M2, m1–m4) and answer (Q1–Q5) is applied (see "Review findings applied").

## Plan

### 1. Where the code lives and how it's exported
| File | Contents | DB imports? |
|---|---|---|
| `src/actions/schemas.ts` | Zod input schemas for the 4 actions (`ItemCreateInput`, `ItemRenameInput`, `ItemMoveInput`, `ItemDeleteInput`), `ActionErrorCode` (all 7 C-02 codes), `ActionSuccess`/`ActionFailure` types, `ActionResultMap` | no (zod and ontology types only) |
| `src/actions/errors.ts` | `class ActionError extends Error { code; details? }`. Used only inside core to abort and roll back. | no |
| `src/actions/run-action.ts` | `runAction`, the registry (`Record<ActionName, handler>`), one handler per action, payload builders, `doneAt` for results | yes |
| `src/actions/index.ts` | Barrel for the new subpath `@cg/core/actions` | yes |
| `src/policy/write-policy.ts` | `assertPersonActor`, `isProjectMember(tx, actorId, projectId)`, `canWriteLane(actor, lane)`. T-007 can reuse `isProjectMember` for read policy. | yes (one query) |

- `package.json` gets one new `exports` entry, `"./actions"` (same `@cg/source`/`types`/`default` triple as `./db`). It exports `runAction`, the policy helpers and the types.
- `src/index.ts` gets one line, `export * from './actions/schemas.js';`. This lets the web app reuse the input schemas for inline validation (US-03) and the error codes, without pulling in drizzle or the drivers. `@cg/core/db` stays DB-only. No edits to `schema.ts`, `drizzle/`, `db/index.ts` or `testing/`, so nothing overlaps with T-005's `src/auth/` work.

### 2. Signature
```ts
export interface ActionContext {
  db: Db;                                // from @cg/core/db; tests pass createTestDb().db
  clock: () => Date;                     // injected; read exactly once per action
  onInternalError?: (err: unknown) => void; // T-008 logs here; never reaches the response
}
export type ActionSuccess<N extends ActionName> = { ok: true; result: ActionResultMap[N]; eventId: string };
export type ActionFailure = { ok: false; error: { code: ActionErrorCode; message: string; details?: unknown } };

export function runAction<N extends ActionName>(ctx: ActionContext, actor: Actor, name: N, input: unknown): Promise<ActionSuccess<N> | ActionFailure>;
export function runAction(ctx: ActionContext, actor: Actor, name: string, input: unknown): Promise<ActionSuccess<ActionName> | ActionFailure>;
```
- `ActionResultMap`: create, rename and move return `{ item: Item }` (C-01, including derived `doneAt`). Delete returns `{ deletedItemId }`.
- `runAction` never throws for expected outcomes. An `ActionError` thrown inside the transaction rolls it back and becomes `ActionFailure`. Anything else becomes `{ code: 'INTERNAL', message: 'Internal error' }`, with no stack or DB text, and the raw error goes to `onInternalError`.
- Core produces `NOT_FOUND`, `FORBIDDEN`, `VALIDATION_FAILED`, `RULE_VIOLATION`, `VERSION_CONFLICT` and `INTERNAL`. `UNAUTHENTICATED` belongs to T-005/T-008 but is in the enum, so T-008 maps code to HTTP status 1:1 from one table.
- The ticket AC writes `runAction(actor, name, input)`. The extra leading `ctx` carries the injected DB and clock (AC 6). The brief asks for this, so I don't count it as a contract deviation.

### 3. Policy order and why
> Built order swaps rows 1 and 2 (plan review m1): the actor check runs first, so agents get FORBIDDEN even for unknown names.

| # | Check | Result | What it could leak |
|---|---|---|---|
| 1 | `name` not in the registry | `NOT_FOUND` | nothing (the action list is public) |
| 2 | `actor.kind === 'agent'`, or the actor's row is missing or has a different org (re-read in DB, so a caller-built `Actor` can't claim `person`) | `FORBIDDEN` | nothing. Agents get 403 whatever the body is (GC-09). |
| 3 | Zod `strictObject` input schema: UUIDs, `stage` enum, `version` int ≥ 1, `title` `.trim().min(1).max(200)` | `VALIDATION_FAILED`, `details = z.flattenError(e).fieldErrors` | nothing. It depends only on the request body, never on DB state. |
| 4 | Load the target (item joined to lane, or lane for create). Missing, or caller isn't a `project_member` of `lane.project_id` | `NOT_FOUND` | nothing. "Missing" and "not visible" give the same response and message. |
| 5 | `lane.actor_id !== actor.id`. Leads included (US-06). | `FORBIDDEN` | that the object exists, which a member can already read on the board |
| 6 | Business rules: `phase_not_in_project`, `done_items_cannot_be_deleted` | `RULE_VIOLATION` + `details.rule` | only to the owner |
| 7 | Version (conditional write) | `VERSION_CONFLICT` | only to the owner |

**Validation before NOT_FOUND/FORBIDDEN (differs from the brief's listed order; question 1).** Validation is the only check that doesn't depend on state. Moving it before step 4 leaks no information about any object. It also has to come first in practice: a malformed `itemId` can't safely be looked up, because Postgres would raise `invalid input syntax for type uuid` → `INTERNAL`. The order that matters for leaks is that every *state-dependent* check runs NOT_FOUND → FORBIDDEN → RULE → VERSION. That way:
- a non-member can't tell "exists" from "doesn't exist" (404 both ways);
- a non-owner can't probe an item's stage (through `done_items_cannot_be_deleted`) or its current version (through 409 vs 200). They always get 403 first.

Putting validation after FORBIDDEN would only change which of two non-leaking errors a malformed cross-lane request gets.

**Phase rule without a leak.** A `phaseId` that doesn't exist, or that belongs to any other project (including one the caller can't see), gives the same `RULE_VIOLATION phase_not_in_project`. Phase existence in hidden projects isn't revealed. Order for create: lane NOT_FOUND → lane FORBIDDEN → phase rule.

### 4. Concurrency and version
All of this runs in one `db.transaction` at default READ COMMITTED:
- **Lane lock.** `SELECT … FROM lane WHERE id = $lane FOR UPDATE` comes first, for every action. For item actions: a non-locking read gets `item.lane_id` and does the policy checks, then the lane is locked, then `SELECT item … FOR UPDATE` re-reads it. Lock order is always lane → item, so there's no deadlock. If the item vanished in between → `NOT_FOUND`. Only the owner can write a lane, so the lock only serializes one person's double-submits; contention is negligible.
- **Version.** Rename and move run `UPDATE item SET …, version = version + 1, updated_at = $now WHERE id = $1 AND version = $2 RETURNING *`. Delete runs `DELETE FROM item WHERE id = $1 AND version = $2 RETURNING *`. Zero rows → throw `VERSION_CONFLICT` → rollback. Because of the lane lock, the re-read already shows the current version. The conditional write is the authoritative check anyway (defense in depth), so GC-07's second call fails even if the lock strategy changes later.
- **Position-append race.** `position = COALESCE(MAX(position), -1) + 1` over `(lane_id, stage)` is computed *after* the lane lock, so two concurrent creates or moves into the same column get distinct, consecutive positions. Positions start at 0 (schema check `>= 0`). Gaps left by moves or deletes are fine, because only order matters. The schema has no unique `(lane, stage, position)`, so it can't enforce this, and adding it would mean a schema change, which is out of scope.
- **Double-submit create (US-03).** Two creates with the same title are two valid actions and both succeed. Preventing duplicates is the UI's job (disable while pending), in the web tickets (T-010+), not T-009 (MCP) (plan review m4). Core can't dedupe without an idempotency key, which isn't in C-02 (question 3).

### 5. Rules
- **Title.** `z.string().trim().min(1).max(200)` in the input schema → `VALIDATION_FAILED` (C-02: "input fails schema"). The stored title is the trimmed one. Length is counted in UTF-16 code units (Zod default); see Open issues.
- **`phase_not_in_project`** (create only; no action changes phase in R1): `SELECT 1 FROM phase WHERE id = $phaseId AND project_id = lane.project_id`. No row → rule.
- **`done_items_cannot_be_deleted`** (D-012): the locked current row has `stage = 'done'` → `RULE_VIOLATION`, checked before version. Rename of a done item and move out of done are allowed.
- **Move to the current stage.** Treated as "append to the end of the same column". Position becomes `MAX(position of others in column) + 1` (unchanged if it's already last), version +1, one `item.move` event with `before.stage = after.stage`. This fits every contract: one event per success, no new error code, and the `doneAt` rule leaves a done item's `doneAt` unchanged. Alternatives: return a new rule `item_already_in_stage`, or a no-op success with no event (which breaks "exactly one event"). See question 2.
- **Rename to an identical title.** This is still a success that writes one event, with `title` equal in `before`/`after`.

### 6. Events and atomicity
- `const now = ctx.clock()` is read once. `item.created_at`/`updated_at`, `lane.last_updated_at` and `event.occurred_at` all equal `now`, set explicitly, never by the DB `now()` default (T-003 F5).
- Exactly one `INSERT INTO event` per success, inside the same transaction as the item write and `UPDATE lane SET last_updated_at = $now`. The event has `id = uuidv7()` (returned as `eventId`), `org_id = lane.org_id`, `actor_id = actor.id`, `object_type = 'item'` and `object_id = item.id`. The payload is checked with `EventPayload.parse` before insert.
- Payload per C-06 (changed fields plus `id`, `stage`, `title`). Timestamps are ISO strings. `doneAt` never appears, because it's derived.

  | Action | `before` | `after` |
  |---|---|---|
  | create | `null` | `{ id, laneId, phaseId, title, stage, position, version: 1, createdAt, updatedAt }` |
  | rename | `{ id, stage, title, version, updatedAt }` | same keys, new values |
  | move | `{ id, stage, title, position, version, updatedAt }` | same keys, new values |
  | delete | full stored snapshot `{ id, laneId, phaseId, title, stage, position, version, createdAt, updatedAt }` | `null` |
- **Failures write nothing, proven three ways:**
  1. Steps 1–3 fail before the transaction opens.
  2. Every later failure throws inside `db.transaction`, which rolls back. Tests snapshot all rows of `item`, `lane` and `event` before and after each failing call (all five error codes) and assert deep equality.
  3. An atomicity test adds a test-only trigger to the cloned test DB (raw SQL in the test, not a migration) that raises on `INSERT INTO event`. It then runs a valid `item.move` and asserts `INTERNAL`, item stage/version/position unchanged and lane `last_updated_at` unchanged. This proves the state change and the event really share one transaction.

### 7. doneAt
Actions never store `doneAt`. The T-003 rule (latest event with `after.stage = 'done'` AND (`before` null OR `before.stage <> 'done'`)) works on these payloads:
- create in done: `before` null ✓
- move now→done ✓
- done→done re-append: excluded ✓
- rename of a done item: excluded ✓
- done→now→done: the latest one counts ✓
- delete: `after` null ✓

Action *results* return a C-01 `Item`, so the handler fills `doneAt` itself:
- `now` when the action moves or creates into done;
- `null` when the stage isn't done;
- for rename or same-stage moves of a done item, one indexed lookup of the latest qualifying event (`event_object_idx`).

A test replays the rule over the event log and checks it against the action result.

### 8. Tests first (written before the code; `npm test -w packages/core -- actions policy`)
**Fixture** (`actions.fixture.ts`, inserted in the test with drizzle, fictional names from C-07): org Meridian Labs.
- Harbor Ops Rollout has phases P1 and P2, with members Ana (lead), Kenji and Amara, each with a lane.
- Internal Tools has phase Q1, with member Priya and her lane.
- Status Agent is `kind: agent`, owner Ana.
- Items: Kenji has "Build data quality checks" (done, P1) and "Backfill 2025 shipments" (now, P1). Amara has "Design berth planning screen" (now, P2). Priya has "Interview support team" (now, Q1).
- The frozen clock starts at `2026-12-06T12:00:00Z` and can be advanced.

| Test | Covers |
|---|---|
| `actions.registry.test.ts`: unknown name → NOT_FOUND; success shape `{ ok, result, eventId }`; INTERNAL hides details, calls `onInternalError` | AC1 |
| `policy.test.ts`: agent → FORBIDDEN for each of the 4 actions (with valid *and* invalid input); Kenji on Amara's item (rename/move/delete) → FORBIDDEN; create in Amara's lane → FORBIDDEN; Ana (lead) on Amara's item → FORBIDDEN; Kenji on Priya's item or lane → NOT_FOUND; a random UUID → NOT_FOUND with the same message as hidden ones; non-owner + done item + delete → FORBIDDEN, not RULE_VIOLATION; non-owner + stale version → FORBIDDEN, not VERSION_CONFLICT | AC2, US-06, GC-05 |
| `actions.rules.test.ts`: title `"  x  "` stored as `"x"`; `""`, `"   "`, 201 chars → VALIDATION_FAILED with `details.title`; exactly 200 → ok; phase from Internal Tools or a random UUID → `phase_not_in_project`; delete done → `done_items_cannot_be_deleted`, item still done; done → now ok; rename done ok; stale version → VERSION_CONFLICT; unknown input keys → VALIDATION_FAILED | AC3, GC-06 |
| `actions.positions.test.ts`: create into an empty column → 0; then 1, 2; move appends to the end of the target column; same-stage move re-appends; `Promise.all` of two creates → distinct consecutive positions | AC4 |
| `actions.events.test.ts`: exactly one event per success with the exact C-06 payloads above; `lane.lastUpdatedAt`, `item.updatedAt` and `event.occurredAt` all equal the frozen clock; snapshot-unchanged for every failure code; event-insert trigger atomicity test; doneAt rule replay | AC5, AC6 |
| `actions.golden.test.ts`: GC-05 (both calls 403, Amara's lane and event count unchanged); GC-06 (delete 422 + rule, item stays done; move to now 200; fixture rows have no events, so the item's history is exactly one `item.move` done→now and the failed delete wrote none); GC-07 (move with v1 ok, repeat with v1 → 409, exactly one move event). Also GC-04 at core level (create, move, move → 3 events by Kenji) as a bonus. | GC-04..07 |
| `actions.postgres.test.ts` (`describe.skipIf(!TEST_DATABASE_URL)`, same pattern as `ontology.postgres.test.ts`): a real parallel race, with two moves on the same version → exactly one ok and one VERSION_CONFLICT, and two creates → distinct positions | §4 race on a real MVCC DB |

## Done
`item.create`, `item.rename`, `item.move` and `item.delete` are built in `packages/core` as the only write path, through `runAction(ctx, actor, name, input)`. Every AC has tests, and GC-04 to GC-07 pass at core level.

| AC | Where it's proven |
|---|---|
| AC1 registry `{ ok, result, eventId }` / typed C-02 errors | `actions.golden.test.ts` › registry (shape, unknown name, INTERNAL hides details and goes to `onInternalError`) |
| AC2 owner-only, agents always FORBIDDEN | `policy.test.ts`: agent × 4 actions × valid and invalid input, plus unknown name; a forged person-shaped agent; other org or unknown actor; Kenji on Amara's item and lane; lead Ana; hidden vs missing give identical NOT_FOUND; non-owner gets FORBIDDEN before RULE and VERSION. GC-05 in `actions.golden.test.ts`. |
| AC3 title / phase / done-delete / version | `actions.rules.test.ts` (pure schemas: trim, 0/blank/201/non-string, exactly 200, strict keys, uuid, version int ≥ 1) + `actions.golden.test.ts` (trimmed title stored, `phase_not_in_project` for a foreign or random phase, `done_items_cannot_be_deleted`, rename done and move out of done allowed, stale version × 3 actions; GC-06, GC-07) |
| AC4 append positions | `actions.golden.test.ts` › positions (0, 1, 2; after existing items; move to the end of the target; same-stage re-append; `Promise.all` creates) |
| AC5 one event, lane freshness, failures write nothing | `actions.events.test.ts` (pure exact C-06 payloads) + `actions.golden.test.ts` (4 actions → 4 events with ids, actor, org and times; delete bumps the lane; before/after snapshots of `item`/`lane`/`event` for all 6 core error codes; event-insert trigger → INTERNAL and full rollback) |
| AC6 injected clock | `actions.golden.test.ts` › clock: `item.updatedAt = lane.lastUpdatedAt = event.occurredAt = clock`, clock read **exactly once**, and failures before the lock never read it |

### Review findings applied
- **Q1** Validation runs before the state-dependent checks. **Q2** A same-stage move re-appends and writes one event (tested). **Q3** No idempotency key. **Q4** Payloads include `version` and `updatedAt`. **Q5** The UTF-16 note is on `ItemTitle` in `schemas.ts`.
- **M1** `ctx.clock()` is read once, inside `lockLane()`, right after `SELECT … FOR UPDATE` on the lane succeeds. A test asserts one read per success and zero reads for failures before the lock. The Postgres race test asserts `lane.last_updated_at` = the highest-`seq` event's `occurred_at`, and that `occurred_at` rises with `seq`.
- **M2** The PGlite `Promise.all` test has a comment saying it checks positions, not locking. `actions.postgres.test.ts` holds the real race (2 moves on one version → exactly one OK + one VERSION_CONFLICT; 4 parallel creates → distinct positions). **It was SKIPPED here (no `TEST_DATABASE_URL`, no Postgres on this machine). Race safety on real Postgres is unverified.**
- **m1** Actor check before the name lookup: an agent calling `item.explode` gets FORBIDDEN (tested).
- **m2** The `doneAt` rule lives in one helper, `deriveDoneAt(db, { id, stage })` in `src/actions/done-at.ts`, exported from `@cg/core/actions`. Action results use it, and a test cross-checks it against an independent replay of the event log. **T-007 should reuse `deriveDoneAt` instead of writing its own copy.**
- **m3** The fixture lives in `actions.fixture.test.ts`, covered by `tsconfig.build.json`'s `*.test.ts` exclude. Confirmed: `dist/actions/` has no fixture file. No tsconfig edit.
- **m4** Double-submit points to the web tickets (T-010+), §4 above.

### Test layout differs from §8 (same coverage)
§8 planned 5 PGlite test files. Run in parallel, they pushed the existing `createTestDb` cold-start check (< 3 s) to 3.4–4.0 s (see Mistakes). There are now **2** DB-backed files: `policy.test.ts`, and `actions.golden.test.ts`, which holds registry, rules, positions, events, clock, atomicity, doneAt and GC-04..07. `actions.rules.test.ts` (input schemas) and `actions.events.test.ts` (C-06 payload builders, which moved into pure `payloads.ts`) are DB-free.

## Files changed
- `packages/core/src/actions/schemas.ts`: input schemas, `ItemTitle`, `ActionErrorCode`, `ActionRule`, result/response types (no DB imports)
- `packages/core/src/actions/errors.ts`: `ActionError`, `notFound()`
- `packages/core/src/actions/payloads.ts`: pure C-06 payload builders, `ItemRecord`
- `packages/core/src/actions/done-at.ts`: `deriveDoneAt` (single implementation of the C-01 rule)
- `packages/core/src/actions/run-action.ts`: `runAction`, registry, handlers, lane lock, events
- `packages/core/src/actions/index.ts`: `@cg/core/actions` barrel
- `packages/core/src/policy/write-policy.ts`: `isWritingPerson`, `isProjectMember`, `canWriteLane`, `DbOrTx`
- Tests: `src/actions/actions.{fixture,rules,events,golden,postgres}.test.ts`, `src/policy/policy.test.ts`
- `packages/core/package.json`: +1 `exports` entry `./actions`. `packages/core/src/index.ts`: +1 line `export * from './actions/schemas.js'`.
- `tickets/T-004-actions-policy-events.md` (Plan, from the plan round), `reports/T-004-impl.md`, `docs/LEARNINGS.md` (L-012)
- Not touched: `schema.ts`, `drizzle/`, `src/auth/`, `src/testing/`, tsconfig, vitest config.

## Interfaces created or changed
- `@cg/core/actions` (new subpath; DB code):
  - `runAction<N>(ctx: ActionContext, actor: Actor, name: N | string, input: unknown): Promise<ActionResponse<N>>`. It never throws.
  - `ActionContext = { db: Db; clock: () => Date; onInternalError?: (err) => void }`
  - `deriveDoneAt(db: DbOrTx, { id, stage }): Promise<string | null>`
  - `isWritingPerson`, `isProjectMember(db, actorId, projectId)`, `canWriteLane(actor, lane)`, `type DbOrTx`
  - Everything from `schemas.ts`.
- `@cg/core` root (DB-free, safe for web): `ItemTitle`, `ItemCreateInput`, `ItemRenameInput`, `ItemMoveInput`, `ItemDeleteInput`, `ActionInputSchemas`, `ActionInputMap`, `ActionErrorCode`, `ActionRule`, `ActionResultMap`, `ActionSuccess`, `ActionFailure`, `ActionResponse`.
- For T-008: map `error.code` to HTTP status 1:1 (C-02 table). `UNAUTHENTICATED` is in the enum but core never produces it. The `FORBIDDEN` message for agents/non-persons is "Only people can change items, and only in their own lane". `NOT_FOUND` is always "Not found" (unknown action: "Unknown action").
- For T-006 (seed via actions): pass a per-call `clock` to back-date events (e.g. done at −5 days).

## Deviations from spec
None. Two notes:
- `runAction` takes a leading `ctx` (DB and clock injection, AC6) on top of the ticket's `(actor, name, input)`.
- `VALIDATION_FAILED` (state-independent) comes before NOT_FOUND/FORBIDDEN, as approved in Q1.

## Self-verification
| Check | Command | Result (pasted output summary) |
|---|---|---|
| verify.sh | `scripts/verify.sh` | `verify: OK`: structure, secrets, protected paths, typecheck (4 workspaces), lint + prettier, test (core 13 files: 87 passed, 2 skipped; api 2; mcp 2), build, e2e 1 passed |
| Ticket checks | `npm test -w packages/core -- actions policy` | `Test Files 6 passed (6) · Tests 65 passed | 1 skipped (66)`. The skipped test is `actions.postgres.test.ts` |
| Real-Postgres race | `actions.postgres.test.ts` (needs `TEST_DATABASE_URL`) | **SKIPPED: race safety on real Postgres is unverified** (no Postgres on this machine) |
| Fixture not in build | Glob `packages/core/dist/actions/*` after build | only schemas, errors, payloads, done-at, run-action, index |

## Open issues
1. **Race safety on real Postgres: SKIPPED / unverified.** Run `TEST_DATABASE_URL=… npm test -w packages/core -- actions.postgres` on a machine or CI job with Postgres (CREATEDB needed) before T-008 ships writes.
2. **Fragile timing check (test infra).** `testing/ontology.testdb.test.ts` asserts cold `createTestDb` < 3 s while every test file cold-migrates PGlite in parallel. This ticket stays green only by keeping to 2 DB test files. T-005/T-007 adding DB test files will likely trip it on merge. That needs a coordinator or test-infra decision, and I didn't change it (L-012).
3. Done items with no events (for example, rows inserted outside actions, as in this fixture) derive `doneAt = null`. The seed must create them through actions (T-006), as planned.
4. Double-submit prevention ("Enter twice creates one item", US-03) is for the web tickets (T-010+).

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)
- L-012: I split the DB tests into 4 PGlite files, plus a fixture sanity test that cold-started PGlite in every importer, including the Postgres-only file. The ticket filter passed, but the full suite failed the existing `createTestDb` cold-start check (3.4–4.0 s > 3 s) and one 5 s timeout. Fix: one DB-backed action test file plus the policy file, pure payload builders, and a DB-free fixture test. No test was weakened.

## Cost
- see ledger

---

# Round 2: test-suite stability

**Trigger:** the round 1 tester saw `npm test -w packages/core` fail 2 of 3 runs. Both failures were in `ontology.testdb.test.ts` (cold `createTestDb` < 3 s, and a 5 s timeout) under parallel PGlite load.

## Change (one file: `packages/core/vitest.config.ts`)
- Two Vitest 5.1.2 projects, both `extends: true` so they keep the root `ssr` conditions and `environment: 'node'`:
  - `core`: `include: src/**/*.test.ts`, `exclude: TIMING_FILES`, runs in parallel, `sequence.groupOrder: 0`.
  - `timing`: `include: TIMING_FILES` (= `src/testing/ontology.testdb.test.ts`), `fileParallelism: false`, `sequence.groupOrder: 1`. Vitest runs groups from lowest to highest, so the measurement starts only after every other file has finished.
- `package.json` `test` script is unchanged (`vitest run`). `npm test -w packages/core`, `verify.sh` and CI still run everything in one command, and CLI filters still apply to both projects.
- No test edited. The timing assertions (warm < 1 s, cold < 3 s) are untouched.
- **maxWorkers: not capped.** With the timing file isolated, the slowest `core` test (first test per file, cold migration) takes about 1.6–1.7 s, far below the 5 s default timeout, so a cap would only slow the suite. Revisit with `maxWorkers` (not wider timeouts) if a later ticket's files push the first test per file near 5 s.
- Not an allowlist: new test files (for example T-005's `src/auth/*.test.ts`) land in `core` automatically.

## Results
| Run | Command | Result | Duration |
|---|---|---|---|
| 1 | `npm test -w packages/core` | pass (13 files, 87 passed, 2 skipped) | 5.22 s |
| 2 | `npm test -w packages/core -- --reporter=verbose` | pass (same). `timing` ran last | 5.21 s |
| 3 | `npm test -w packages/core` | pass | 5.47 s |
| 4 | `npm test -w packages/core` | pass | 5.46 s |
| 5 | `npm test -w packages/core` | pass | 5.47 s |
| (6) | core step inside `scripts/verify.sh` | pass | 5.88 s |

- Isolated timing line: run 2 printed `createTestDb cold=577 warm_max=73`. A standalone `--project timing` run printed `createTestDb cold=570 warm_max=74`.
- `npm test -w packages/core -- actions policy`: pass, 6 files, 65 passed, 1 skipped (the Postgres-only test).
- `scripts/verify.sh`: `verify: OK` (structure, secrets, protected paths, typecheck, lint, test, build, e2e).

## Rule for future tickets
- A test that measures wall-clock time goes in `TIMING_FILES` in `packages/core/vitest.config.ts`, and only there. Every other test file runs in parallel in `core`, so there is no longer a limit on PGlite test files per ticket (L-012, now fixed).
- If DB tests start timing out at 5 s, cap `maxWorkers` for `core`. Don't raise timeouts.

Open issue 2 from round 1 is resolved by this change.
