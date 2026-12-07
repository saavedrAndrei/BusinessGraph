# T-011 test report (round 1)

- Agent: tester · Branch tested: t011-web-board · Commit: see git log (tester commit on top of the implementer's) · Date: 2026-12-07
- Verdict: PASS

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| 1. Rows by name; Done/Now/Next; items by position; phase chip on each item | PASS | `board.spec` "board opens directly…" (rows Amara, Ana, Kenji, Lucas; 12 chips for 12 items). Tester: `board-tester` "items are in server position order" (Kenji Done order). |
| 2. Done "done N days ago", exact date on hover and focus | PASS | `board.spec` tooltip test (hover + keyboard focus + Escape); tester test focuses the date and checks the tooltip text `Done on YYYY-MM-DD HH:MM UTC`, hidden after blur. |
| 3. Filter keeps all rows; "Nothing here"; "No work yet" | PASS (partial, see note) | GC-01/03 keep 4 rows. Tester: Phase 1, Phase 2 keep 4 rows; back to All restores Kenji's exact original item list. "No work yet" is not covered by e2e (the seed can't produce it); not exercised. |
| 4. "updated <relative>" and text Stale badge | PASS | GC-08 test: Lucas "Stale" + "updated 5 days ago"; the other three have no Stale. |
| 5. Not a member → "Project not found"; API failure → banner with retry, last board kept | PASS | `board.spec`: non-member and unknown id show identical `main` text. Failure test: `page.route` aborts the board request after load → alert, Kenji's Now stays, Retry (route removed) clears the alert. |
| 6. Text only (GC-12); AA; usable at 375 px | PASS | Tester probe `<i>…</i> <img onerror>` renders literally, no `i`/`img` elements, deleted afterwards and absent from the API board. At 375 px Lucas's three columns stay inside the viewport, no horizontal scroll. AA from computed styles: Stale, chip and "updated" text all ≥ 4.5:1 (asserted). |

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| GC-01 | PASS | Kenji Phase 1 Done = exactly [Ingest shipment feed, Build data quality checks], "done 5 days ago", "done 2 days ago". |
| GC-02 | PASS | 4 Now items with owners: Ana "Draft Phase 2 plan with customer", Amara "Design berth planning screen", Kenji "Backfill 2025 shipments", Lucas "Fix time zone bug in arrival times". |
| GC-03 | PASS | Phase 2 Next: Ana "Run Phase 2 kickoff", Amara "Usability test with two operators", Kenji "Expose shipments API for operator app", Lucas "Nothing here". |
| GC-08 | PASS | Lucas Stale + "updated 5 days ago"; others not stale. |
| GC-12 (UI) | PASS | Implementer's probe (`<b>now</b>` shown literally, no `<b>`) plus the tester probe. Both delete their probe. |
| GC-13 step 3 | PASS | `signin.spec` GC-13 UI test passes in every run (asserts the Harbor board after sign-in). |

## Regression
- `scripts/verify.sh` → OK (typecheck, lint, core 148, api 98, mcp 41, web 19, build, e2e 24 passed).
- `npm run test:e2e -- board` ×2 → 24/24 and 24/24, after the tester tests were isolated.

## Tests added (4, `tests/e2e/board-tester.spec.ts`)
Filter round trip; item order + tooltip on focus; 375 px columns + computed AA contrast; HTML probe lifecycle.

## Notes for the coordinator
- **Isolation hazard (found and fixed in my tests):** the implementer's GC-12 test creates its probe in Amara's Harbor lane for a short time. My first version used the same lane in a parallel worker and broke GC-03 (one flaky failure). My probe now lives in Priya's Internal Tools project, which no Harbor test reads. The implementer's probe is safe only while no other spec reads Harbor in parallel. Any future Harbor spec that counts items or reads Amara's lane could race with it. A seeded flag or a dedicated project would remove this.
- Not covered by e2e: "No work yet", the multi-project picker.

## Failures for the implementer
None.

## Cost
- see ledger
