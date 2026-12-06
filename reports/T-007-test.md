# T-007 test report (round 1)

- Agent: tester · Branch tested: t007-read-queries · Commit: see git log · Date: 2026-12-06
- Verdict: PASS

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| 1. Four queries return exactly the C-03 shapes | PASS | Read `shapes.ts` (strict Zod, no extra keys) and `queries.ts` (explicit field mapping, no counts or scores). Tests strict-parse Board, LaneView, ProjectList and ItemHistory and assert exact key sets. `npm test -w packages/core -- queries` → 4 files, 34 passed. |
| 2. Read policy; hidden or missing → identical NOT_FOUND | PASS | Test "non-member gets NOT_FOUND…" does `toEqual` on the full error object for board, lane and history, against the same result for random uuids. Malformed ids → same NOT_FOUND. Spoofed kind, owner or org, and unknown actors, are covered. Agent board `toEqual` owner board. |
| 3. Board: all lanes, name order, position order, phase filter keeps lanes, doneAt | PASS | Name and ordinal order asserted. The added `queries.tester.test.ts` creates items whose titles disagree with position order and shows the board follows position, not title or insertion order. GC-03 shows Lucas's lane kept under the Phase 2 filter. doneAt: batch equals single for every item. Rename leaves doneAt at the move (GC-01, −2 d). done→now→done takes the latest move. |
| 4. Freshness stale iff older than STALE_AFTER_DAYS, injectable clock | PASS | `freshnessOf` boundary: exactly 3 d → fresh, +1 ms → stale. Direction is "strictly older than". The added tester test checks the same boundary through `getBoard` with an injected clock. A custom `staleAfterDays` is also tested. |
| 5. History of a deleted item: item null, events by seq | PASS | Deleted-item test for Ana, the agent and Kenji: `item: null`, actions `[create, delete]`. A non-member gets NOT_FOUND, identical to a random id. Live-item history events are in seq order. |
| 6. Board p95 < 300 ms | PASS | `npm test -w packages/core -- queries --silent=false` → `board p95=2.0ms (runs=30)`. The implementer measured 3.4 ms. The bench file is in TIMING_FILES (checked in `vitest.config.ts`). |

## Golden cases (core level)
| Case | Result | Evidence |
|---|---|---|
| GC-01 | PASS | Test asserts Kenji Done under the Phase 1 filter: Ingest (−5 d), Build data quality checks (−2 d), with exact ISO doneAt values. |
| GC-02 | PASS | Test asserts everyone's Now titles in display-name order. |
| GC-03 | PASS | The Phase 2 filter keeps 4 lanes. Next titles match the golden case, and Lucas's Next is `[]`. |
| GC-08 | PASS | Only Lucas is stale, with lastUpdatedAt −5 d. His Next is empty. |
| GC-10 | PASS | The agent lists only Harbor. The Internal Tools board gives NOT_FOUND equal to a random id. |

Fixture is built in tests via `runAction` (T-006 seed not merged). The golden runner (T-013) should re-run these against the real seed.

## Judgement of the three gaps the implementer filled
- Malformed `phaseId` → VALIDATION_FAILED: ok. The check runs before authorization and depends only on the input string, so it leaks nothing about existence. It is consistent with C-02's use of VALIDATION_FAILED.
- Unknown well-formed `phaseId` → all lanes, empty items: ok. This follows "the filter removes items, keeps every lane". It can't distinguish a phase in a hidden project from a missing one.
- Deleted item with no create event → NOT_FOUND: ok. It is unreachable through actions and fails closed, which matches D-016.
- Observation (not a failure): a deleted item is authorized through the create event's `laneId`. If a lane were deleted, history becomes NOT_FOUND. The spec has no lane deletion, so this is fine for now.

## Regression
- `scripts/verify.sh` → `verify: OK` (run twice: before and after adding my tests). After: core 18 files, 130 passed + 2 skipped (pre-existing); api 67; mcp 2; build ok; e2e 1.
- `npm test -w packages/core -- queries` → 4 files, 34 passed (30 implementer + 4 tester).
- `npm test -w packages/core` ×2: run 1 → 17 files, 126 passed, 2 skipped. Run 2 → 17 files, 126 passed, 2 skipped (both before adding my file). The latest full run is inside verify.sh: 130 passed.

## Tests added
`packages/core/src/queries/queries.tester.test.ts`: board freshness boundary through the real query, and position ordering with titles that disagree with it.

## Failures for the implementer
None.

## Cost
- see ledger
