# T-004 test report (round 1)

- Agent: tester · Branch tested: t004-actions-policy-events · Commit: 22df39a · Date: 2026-12-06
- Verdict: PASS (with a test-stability warning, see Regression). Race safety on real Postgres is SKIPPED / unverified.

I added no tests. I read each test and checked that it asserts its criterion. The existing coverage is enough.

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| AC1 Registry returns `{ok,result,eventId}` or a typed C-02 error | PASS | `actions.golden.test.ts` "registry (AC1)": the success keys are exactly `eventId, ok, result`. An unknown name gives `NOT_FOUND` and writes nothing. A DB error gives `INTERNAL` with no leak of the raw message. `run-action.ts` never throws. |
| AC2 Owner-only; agents `FORBIDDEN` for all actions | PASS | `policy.test.ts`: an agent gets `FORBIDDEN` for all four actions, with valid and junk input and for the unknown name `item.explode`, and the snapshot is unchanged. A forged person-shaped actor for an agent row, an actor from another org and an unknown actor are all `FORBIDDEN`. Kenji gets `FORBIDDEN` on Amara's lane for rename, move, delete and create. The lead Ana gets no extra rights. A non-owner gets `FORBIDDEN`, not `RULE_VIOLATION` or `VERSION_CONFLICT`. A non-member gets the identical `NOT_FOUND` body for a hidden item and a random id, and the same for a hidden lane. In `run-action.ts` the agent check (`isWritingPerson`) runs before the name check, so removing it would fail these tests. |
| AC3 Rules | PASS | Title: `actions.rules.test.ts` and `actions.golden.test.ts` cover trimming and the 200-character limit, and reject empty and 201-character titles. A blank title gives `VALIDATION_FAILED`. `phase_not_in_project` is tested for another project's phase and for a random id, with the snapshot unchanged. `done_items_cannot_be_deleted` is tested. Stale versions on rename, move and delete give `VERSION_CONFLICT` with the snapshot unchanged. |
| AC4 Positions append to the end | PASS | Golden test "positions (AC4)": create gives 0, 1, 2 and then 1 in a column that already has one item. A move appends to the end of the target column. A move to the same stage re-appends the item. |
| AC5 One event per success, `lane.last_updated_at` set, failures write nothing | PASS | "one event per success": the four actions write the exact C-06 payloads, with the event id from the result. "clock and lane freshness": `item.updatedAt = lane.lastUpdatedAt = event.occurredAt`, the clock is read exactly once, and Amara's lane is untouched. "failures write nothing": the item, lane and event snapshot is unchanged for NOT_FOUND, FORBIDDEN, VALIDATION_FAILED, RULE_VIOLATION and VERSION_CONFLICT. Atomicity: a trigger makes the event insert fail, and the result is `INTERNAL` with a full rollback. |
| AC6 Injectable clock | PASS | `ctx.clock` is the only time source. The tests use a frozen, advanceable clock and count its reads. |

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| GC-05 cross-lane write denied | PASS | `actions.golden.test.ts`: Kenji's move and create in Amara's lane are both `FORBIDDEN`. Her lane and items are unchanged and there are 0 events. |
| GC-06 done-item rules | PASS | Deleting a done item gives `RULE_VIOLATION done_items_cannot_be_deleted`. A move to now then succeeds, and the history is a single move event (done→now). |
| GC-07 version conflict | PASS | A second move with the old version gives `VERSION_CONFLICT`, and there is exactly one move event. |
| deriveDoneAt rule | PASS | `done-at.ts` implements `after.stage='done' AND before IS DISTINCT FROM 'done'`. The test is checked against an independent replay across create-in-done, done→now→done, rename and a same-stage move. A rename of a done item doesn't move `doneAt`. |
| Race safety on real Postgres | SKIPPED / unverified | `actions.postgres.test.ts` is gated on `TEST_DATABASE_URL`, which is not set. The impl report says so. The PGlite `Promise.all` test only checks position arithmetic, as its comment states. Run it on a Postgres before T-008 ships. |

## Regression
- `scripts/verify.sh` → `verify: OK` (core 13 files: 87 passed, 2 skipped; api 2; mcp 2; build; e2e 1).
- `npm test -w packages/core -- actions policy` → 6 files, 65 passed, 1 skipped (the Postgres race).
- `npm test -w packages/core` ×3 (run on their own, outside verify.sh):

| Run | Result |
|---|---|
| 1 | FAIL: `ontology.testdb.test.ts` "cold call < 3 s" hit the 5000 ms test timeout |
| 2 | PASS (87 passed, 2 skipped) |
| 3 | FAIL: `ontology.testdb.test.ts` cold = 3956 ms, expected < 3000 |

- **The current layout is NOT stable.** 2 of 3 standalone runs failed, and verify.sh and the ticket run passed. The failing test is the T-003 `createTestDb` cold-start timing check. It is load-dependent: PGlite cold migration is slow when several test files run in parallel. No T-004 assertion failed in any run.
- The core package now has about 6 files that start PGlite: `ontology.event-guard`, `ontology.schema`, `ontology.tester-extra`, `testing/ontology.testdb`, `actions.golden`, `policy`. The implementer already put all DB-backed action tests in one file. That is not enough.
- **Limit for future tickets:** add no new DB-backed test files in core (put new DB tests in an existing file), and do it today. The better fix is for the next ticket to make the timing check robust. For example, move it into its own project with `fileParallelism: false`, or relax or remove the wall-clock assertion. I suggest that rather than a file-count cap. The coordinator should decide. I did not touch the tests or the config.

## Failures for the implementer
None for T-004 acceptance. The flaky `createTestDb` check is pre-existing T-003 code and is reported above. To reproduce it, run `npm test -w packages/core` repeatedly.

## Cost
- Model: Sonnet 5.5 · Cost: see ledger
