# T-004 review report (round 1, PLAN mode)

- Agent: reviewer (fresh context: read only the ticket, SPEC C-01/C-02/C-06/§5/§6, D-006, D-012, merged T-003 code, T-005/T-007/T-008 tickets for scope) · Date: 2026-12-06
- Verdict: **APPROVE** (no design concern; 2 major and 4 minor items to fold into the implementation)

## Summary
The plan meets every acceptance criterion and fits ARCHITECTURE. It keeps one write path in framework-free core, puts policy in `src/policy`, adds no schema change and doesn't overlap T-005's `src/auth/`. The policy order doesn't leak whether an object exists. The conditional `UPDATE … WHERE version` is the authoritative version check, and the plan proves that failures write nothing at three levels, including the event-insert trigger test. Nothing here would be costly to undo, so there's nothing to escalate to Andrei.

## Answers to the implementer's questions
1. **Validate first: yes.** Validation depends only on the request body, so it leaks no state. Mapping a malformed UUID to NOT_FOUND would need a DB lookup that raises a uuid syntax error and becomes `INTERNAL`. The order that matters for leaks is the state-dependent one, NOT_FOUND → FORBIDDEN → RULE → VERSION, and the plan keeps it.
2. **Re-append: yes.** It fits C-02 (append to end of target column) and C-06 (one event per success), and it needs no new rule code, which would be a spec change. The `doneAt` rule already excludes done→done. The web ticket should simply not offer "move to current stage".
3. **UI is enough for R1.** An idempotency key changes C-02 and needs Andrei. US-03's "Enter twice creates one item" is a UI criterion: disable while pending. Small correction: that belongs to the web ticket (T-010+), not T-009 (MCP).
4. **Include `version`/`updatedAt`.** They really do change on every write, so the literal reading of C-06 includes them. History can then show which version each event produced, which helps explain a 409.
5. **UTF-16: acceptable.** The browser's `maxLength`/`.length` counts UTF-16 units too, so client and server agree. Note it in the schema comment.

## Answers to "Also check"
- **Policy order.** A non-member gets the same NOT_FOUND and message whether the item is missing or hidden. The plan tests this with a random UUID and with Priya's item. Phase existence in hidden projects isn't revealed, because a missing phase and a foreign phase give the same rule error. A non-owner always gets FORBIDDEN before any rule or version check, so they can't probe stage or version. Agents get FORBIDDEN before validation. The one exception is an unknown action name, which gives 404 (see m1).
- **Race safety.** The item path does a non-locking policy read, then locks the lane `FOR UPDATE`, then locks the item `FOR UPDATE` (re-read). The lock order is fixed, so there's no deadlock. Non-owners never take locks, so they can't block another person's lane. Two concurrent creates into one column: the second transaction blocks on the lane lock. Under READ COMMITTED, its `MAX(position)` statement then takes a fresh snapshot and sees the first transaction's committed row, so positions are distinct and consecutive. Version: the conditional write returning 0 rows → VERSION_CONFLICT, with no read-then-write race.
- **Events, atomicity and clock.** One event per success, in the same transaction as the item write and `lane.last_updated_at`, with every timestamp from one injected clock read and explicit values (no DB `now()`). Failures write nothing, proven by short-circuiting before the transaction, rolling back on any throw, before/after snapshots of `item`/`lane`/`event` for every error code, and the trigger atomicity test. Delete also bumps `last_updated_at` (US-07 "any action").
- **doneAt (T-007).** Move payloads carry `before.stage`/`after.stage`, create has `before = null`, rename carries `stage` on both sides, and delete has `after = null`. The rule distinguishes all six cases correctly.
- **Bundle and scope.** The root re-exports only `schemas.ts` (zod and ontology types). DB code stays behind the new `./actions` subpath. No `schema.ts`/`drizzle/`/`testing/` edits. HTTP stays in T-008 and reads stay in T-007.
- **Seed fit (T-006 / US-09 "via actions").** Because the clock is per-call and injected, the seed can create done items at −5 days and so on. Nothing blocks it.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| M1 | major | `reports/T-004-impl.md` §6 ("`ctx.clock()` is read once") / §4 | The plan doesn't say *when* the clock is read. If it's read before waiting on the lane lock, two racing actions on one lane can commit out of order. The later commit then writes an older `now`, so `lane.last_updated_at` goes backwards and `occurred_at` stops being monotonic with `seq`. Rare (owner-only concurrency) but a real correctness bug, and cheap to avoid. | Read `ctx.clock()` once, **after** the lane `FOR UPDATE` succeeds. In the Postgres race test, assert that `last_updated_at` equals the `occurred_at` of the event with the highest `seq`. |
| M2 | major | `reports/T-004-impl.md` §8 (`actions.positions`/`Promise.all` on PGlite, `actions.postgres.test.ts`) | PGlite is a single connection and serializes transactions, so the `Promise.all` test passes even without any lock. Only the real-Postgres test proves race safety, and it's skipped unless `TEST_DATABASE_URL` is set. The concurrency claim could ship unverified. | Keep both. In the impl/test reports, record whether the Postgres test actually ran (output pasted). If it didn't, list "race safety on real Postgres: unverified" under open issues instead of claiming it. Comment in the PGlite test that it checks positions, not locking. |
| m1 | minor | `reports/T-004-impl.md` §3 rows 1–2 | An agent calling an unknown action gets 404, but C-02/T-008 say "agent tokens always get 403". Neither response leaks anything, but "always" isn't literally true. | Swap steps 1 and 2 (actor check before name lookup), or have T-008 check the agent before routing. Cost: one line. |
| m2 | minor | `reports/T-004-impl.md` §7 (handler computes `doneAt`) | The `doneAt` rule would be implemented here *and* in T-007 (`ontology/types.ts` says "computed by the read layer"). Two copies can drift. | Put the rule in one small helper (for example `deriveDoneAt(tx, itemId)` next to the actions, exported from `@cg/core/actions`). Note in the report that T-007 should reuse it. The replay test already cross-checks it. |
| m3 | minor | `reports/T-004-impl.md` §8 (`src/actions/actions.fixture.ts`) | `packages/core/tsconfig.build.json:11` excludes only `src/**/*.test.ts`, so the test-only fixture would be compiled into `dist/` and could be imported by production code. | Either have each test build the fixture through a helper defined inside the `*.test.ts` files, or keep the file and state in the report that it ships in `dist/` and holds fictional data only. Don't edit the tsconfig in this ticket. |
| m4 | minor | `reports/T-004-impl.md` §4 last bullet | The plan points to T-009 for double-submit, but T-009 is MCP. | Point to the web ticket (T-010+) so the coordinator carries "disable while pending" there. |

## Checks
- [x] Plan matches the ticket's acceptance criteria (AC1–AC6) and contracts C-01, C-02, C-06, D-006, D-012
- [x] Every AC and GC-05/06/07 has a named test written first (plus GC-04 at core level)
- [x] Architecture: core is framework-free, actions are the only write path, policy in `src/policy`, no schema change
- [x] No overlap with T-005 (`src/auth/`), T-007 (queries) or T-008 (HTTP)
- [x] Error, permission, conflict and rule states covered, each with a "nothing written" assertion
- [x] Fictional fixture data only (C-07 names)
- [n/a] Code, diff and verify.sh: plan mode, no code yet

## Cost
- see ledger
