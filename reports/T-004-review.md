# T-004 review report (round 2, CODE mode)

- Agent: reviewer (fresh context: read only the ticket, SPEC C-01/C-02/C-06/§6, the full `git diff main...HEAD` and the touched files; impl/test reports read afterwards, only for their claims) · Date: 2026-12-06
- Plan review (round 1, PLAN mode, APPROVE) is at commit `0b9cdc7`: `git show 0b9cdc7:reports/T-004-review.md`
- Verdict: **NO BLOCKERS** (0 blocker, 0 major, 4 minor)

## Summary
The write path is correct against C-02 and C-06 and matches the approved plan. All four actions run in one transaction. Policy runs in the agreed order (person check → name → schema → NOT_FOUND → FORBIDDEN → lane lock + clock → item lock → rules → conditional write → event + freshness). Error codes map 1:1 to C-02, so T-008 only needs code→HTTP status. `deriveDoneAt` is shared and correct. I ran `scripts/verify.sh` myself and it passed: core had 13/13 test files, 87 passed and 2 skipped (the two Postgres-gated tests). Real-Postgres race safety is still **unverified**, as both reports honestly say. It's an environment gap, not a code finding (see Open items).

## Plan findings: did they land?
| Plan item | Landed | Evidence |
|---|---|---|
| M1 clock read after lane lock | yes | `run-action.ts:93-101` `lockLane` runs `SELECT … FOR UPDATE` and then `env.clock()`. It's the only clock call, used by create (`:185`) and the item path (`:112`). Lock order is lane (`:112`) then item (`:113`) on every path. Version checks are conditional writes: `:232`, `:254`, `:280` add `WHERE id AND version`, and 0 rows → `VERSION_CONFLICT`. No read-then-write. Tests: `actions.golden.test.ts:369-387` (exactly 1 read; `updatedAt = lastUpdatedAt = occurredAt`), `:398-411` (failures before the lock never read the clock). `actions.postgres.test.ts:97-101` asserts `lastUpdatedAt` = the last event's `occurredAt` and that `occurred_at` is monotonic with `seq` (skipped here). |
| M2 race test honesty | yes | Comment at `actions.golden.test.ts:289-290`. Both reports mark real-PG race safety SKIPPED/unverified (`T-004-impl.md:138,181,185`; `T-004-test.md:25`). |
| m1 agents FORBIDDEN even for unknown names | yes | `run-action.ts:346-349`: the actor check runs before the name lookup. Test at `policy.test.ts:38`. |
| m2 single `deriveDoneAt` | yes | `done-at.ts`, exported from `@cg/core/actions` (`actions/index.ts:5`). |
| m3 fixture kept out of `dist/` | yes | Renamed to `actions.fixture.test.ts`, so `tsconfig.build.json`'s `src/**/*.test.ts` exclude covers it. No tsconfig edit. |
| m4 double-submit → web tickets | yes | `T-004-impl.md:64,188` |

## Specific checks
- **Failures write nothing.** Early returns (agent, unknown name, validation) all happen before `db.transaction` (`run-action.ts:346-351`). Every in-transaction failure throws `ActionError`, so the transaction rolls back. *Spot-check of whether tests would catch a missing rollback:* `golden:437-460` (event-insert trigger) would fail, because the item UPDATE has already run when the event insert raises. The table test at `golden:414-435` would **not** fail. By design, every one of those failures rejects before any write (rule, FORBIDDEN and NOT_FOUND come before the write, and VERSION_CONFLICT writes 0 rows). So exactly one test proves rollback. That's correct, but thin (see m1 below).
- **C-06 payloads** (`payloads.ts`). Rename: `{id, stage, title, version, updatedAt}`. Move: the same plus `position`. Create: `before = null` with the full row. Delete: `after = null` with the full row. Every event is checked with `EventPayload.parse` before the insert (`run-action.ts:156`). Exact shapes are asserted at `golden:325-357`.
- **`deriveDoneAt`, all six cases.** Create into done → match (before NULL). Create elsewhere → null. Move into done → match. Done→done re-append → excluded, so the earlier time is kept. Move out of done → stage ≠ done → null. Rename while done → before.stage = done → excluded. Delete → no item. Cross-checked by an independent replay (`golden:465-503`).
- **Error codes vs C-02.** `ActionErrorCode` (`schemas.ts:51-59`) is exactly the C-02 set. Core never emits `UNAUTHENTICATED`, which is documented. `INTERNAL` carries no details, and the raw error goes only to `onInternalError` (`golden:148-160`).
- **Race and lock reasoning.** The item path peeks `lane_id` without a lock, checks policy, locks the lane, then locks and re-reads the item. A vanished or moved item → NOT_FOUND (`:114`). Non-owners never take a lock. `nextPosition` runs under the lane lock, and its new statement snapshot (READ COMMITTED) sees the committed rows.
- **Round 2 Vitest config** (`vitest.config.ts`). The `core` project includes `src/**/*.test.ts` minus `TIMING_FILES`. `timing` runs `ontology.testdb.test.ts` alone, last. All 13 `*.test.ts` files under `packages/core/src` ran in my `verify.sh` run ("13 passed"). New files join `core` automatically. `ontology.testdb.test.ts` isn't in the diff, so no assertion changed. CI runs `scripts/verify.sh` (`.github/workflows/verify.yml:28`), so it covers both projects. I didn't run `npm test -w packages/core -- actions policy` myself, because it isn't in my allowed commands. The impl report says it passes (6 files, 65 passed, 1 skipped). Vitest file filters apply across projects, so I have no reason to doubt it.
- **Exports.** The root (`src/index.ts`) adds only `actions/schemas.js` (zod and types, no DB). `runAction`, `deriveDoneAt` and the policy helpers sit behind the new `./actions` subpath. `npm run build` passed.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| m1 | minor | `packages/core/src/actions/actions.golden.test.ts:437-460` | Only one test would catch a missing rollback, and it covers only "item UPDATE then event fails". Nothing checks that the **event** row rolls back when a later step (the `lane.last_updated_at` update, `run-action.ts:158`) fails. | Add a second trigger case: `BEFORE UPDATE ON lane` raises. Assert `INTERNAL` and an unchanged `snapshot` (item, event and lane). Same pattern, about 10 lines. |
| m2 | minor | `packages/core/src/actions/actions.postgres.test.ts:90-92` | The real-PG race asserts distinct, non-negative positions, but AC4 says "append to the end". `.sort()` is lexicographic. The Now column is empty after the moves, so the exact expectation is known. | `const ps = …sort((a, b) => a - b); expect(ps).toEqual([0, 1, 2, 3]);` |
| m3 | minor | `packages/core/src/actions/actions.fixture.test.ts:181-188` | The fixture's own `describe('T-004 test clock')` registers in every file that imports it (golden, policy, postgres) plus itself, so it runs 4×. Harmless, but it inflates counts and confused round 1 (L-012). | Move the clock self-test into `actions.events.test.ts`, which is DB-free, and leave the fixture with exports only. |
| m4 | minor | `tickets/T-004-actions-policy-events.md:50-51` | The ticket's Plan still lists "1. Unknown name → NOT_FOUND, 2. Actor is an agent". The code deliberately swapped them (plan review m1, `run-action.ts:2-3`). A T-008 implementer reading the ticket would get the order wrong. | Swap the two lines and append "(swapped per plan review m1)". |

## Merge risk with T-005 (parallel; owns `src/auth/`)
1. **`packages/core/package.json` `exports`.** Both tickets add a block right after `"./db"`. That's a textual conflict, but trivial: keep both blocks.
2. **`docs/LEARNINGS.md`.** Both append at the end of the file, so expect a conflict. Check the IDs too: this branch uses **L-012**. If T-005 also picked L-012, the second branch to merge must renumber, and the reference in `vitest.config.ts:5` must point to the right ID.
3. **`packages/core/src/index.ts`.** If T-005 adds a root export, both append after line 4. Trivial conflict.
4. **`packages/core/vitest.config.ts`.** No conflict unless T-005 also edited it. T-005's `src/auth/*.test.ts` will run in the `core` project automatically. If T-005 added a wall-clock check, it must go in `TIMING_FILES`.
5. **Semantics.** T-005 must produce the `Actor` that `runAction` receives. `isWritingPerson` re-reads the actor row and requires the same `orgId` (`write-policy.ts:19-27`), so T-005 must pass the DB actor's real `orgId`. Agents with tokens are rejected here regardless.

## Open items (not findings)
- **Race safety on real Postgres: unverified.** `actions.postgres.test.ts` was skipped (no `TEST_DATABASE_URL`). The coordinator should leave the concurrency claim unticked until someone runs `TEST_DATABASE_URL=… npm test -w packages/core -- actions.postgres` and logs the output, before T-008 exposes writes.
- For T-007: reuse `deriveDoneAt` and `isProjectMember` from `@cg/core/actions`. For T-008: map `ActionErrorCode` → HTTP status per the C-02 table. Core already returns the bodies.

## Checks
- [x] Matches the ticket's acceptance criteria (AC1–AC6) and contracts C-01 (`doneAt`), C-02 (codes, order, shapes), C-06 (payloads); D-006 owner-only and D-012 done-delete rule
- [x] Plan vs. what was built: M1, M2 and m1–m4 all landed. The only stale plan text is m4 above.
- [x] No out-of-scope changes: no `schema.ts`/`drizzle/`/`src/auth/`/HTTP edits. The vitest config change is the round 2 fix, documented in L-012.
- [x] No weakened or deleted tests: the timing file is untouched, and 13/13 core files ran
- [x] Error, permission, conflict and rule states handled, each with a "nothing written" assertion
- [x] No secrets, real names or client data (C-07 fictional names)
- [x] `scripts/verify.sh` run by me: `verify: OK`
- [ ] Ticket filter `-- actions policy`: not run by me (command not permitted); the impl report says it passes
- [ ] Real-Postgres race: skipped, unverified

## Cost
- see ledger
