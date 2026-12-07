# T-011 review report (round 1)

- Agent: reviewer (fresh context: read only the ticket, spec sections and the diff) · Mode: code · Date: 2026-12-07
- Verdict: NO BLOCKERS (APPROVE)

The security-reviewer runs separately. This review covers correctness, fit with C-03, accessibility, and test quality and isolation.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | major | tests/e2e/board.spec.ts:186-227 | The GC-12 probe writes to Harbor, the shared project that every board, GC and sign-in spec reads. Other workers can see it while it exists. Today no other file reads Amara's Next or counts Harbor items, so nothing races now. `item.create` and `item.delete` also bump Amara's `lastUpdatedAt` and add 2 events for the rest of the run, and `delete` can't undo that. Any later spec that asserts Amara's "updated N days ago" or Harbor event counts (T-012 will likely do this) would fail depending on order. If the `finally` delete ever fails, the CI retry of the serial group would see 13 items and 2 Phase 2 Next items for Amara, so tests 1 and GC-03 would fail. | Put the probe in Priya's Internal Tools lane, as the tester's probe does. GC-12 (UI) only needs the title to render as literal text in some board, and nothing in it is Harbor-specific. Then no spec mutates Harbor's seed. |
| 2 | major | apps/web/src/Board.tsx:82-83, apps/web/src/Projects.tsx:89-106 | The "No work yet" acceptance criterion and the multi-project picker have no test. A component test is not cheap: apps/web has no jsdom or testing-library, and adding them would bring new dependencies. An e2e test with `page.route` is cheap. | Add 2 e2e tests. (a) Use `page.route('**/api/projects/*/board')` to return the real board with every `items.*` set to `[]`, then assert "No work yet" and no filter. (b) Use `page.route('**/api/projects')` to return 2 projects, then assert the picker buttons, the URL after a click, and that "All projects" returns to the list. |
| 3 | minor | tests/e2e/board-tester.spec.ts:114-120,158-160 | The tester's API sign-in never checks the `/api/session` status, so a failure surfaces later as a confusing `laneId` undefined error. `api.dispose()` sits outside `finally`, so it leaks when the test fails. | Add `expect(res.status()).toBe(204)` and move `dispose()` into `finally`. |
| 4 | minor | apps/web/src/Board.tsx:32 | If a refetch removes the selected phase, `phaseId` stays set. Every cell then shows "Nothing here" and no radio is checked. | Reset to `ALL` when `board.phases` no longer contains `phaseId` (derive: `const active = board.phases.some(p => p.id === phaseId) ? phaseId : ALL`). |
| 5 | minor | apps/web/src/Board.tsx:83 | A project that has members but no items shows only "No work yet" and hides the member rows. This is a reasonable reading of the acceptance criterion, but it is not stated anywhere. | Note this as an interpretation in the implementer's report, or keep the rows under the message. Either is fine. |

## What I verified (by reading the code; I did not run `scripts/verify.sh`, because the tester reported it green with 24/24 e2e ×2)
- **Data flow:** query keys are `['projects']` and `['board', id]`. TanStack v5 keeps `data` after a failed refetch, so the board stays under the banner. The banner shows "Showing the last board loaded." with a Retry button that is disabled while fetching. The first load with no data shows a separate error and Retry. A 404 shows "Project not found" whether or not old data exists, which is correct.
- **Client-side phase filter:** equivalent to `?phaseId=` under C-03. The full board already contains every item, and the filter only drops non-matching items. Lanes are always rendered (line 109). The order stays as the server sent it: by position, and members by `displayName`.
- **Time:** both `relativeTime` and the "updated" text use `board.generatedAt`. The browser clock is never used. Values are floored. Clock skew gives "just now". GC-01 (5 and 2 days) and GC-08 (Lucas 5 days) are asserted exactly in e2e, and the unit tests cover the boundaries. Exact dates are shown in UTC.
- **Accessibility:**
  - "Stale" is a text badge, and its contrast is asserted at 4.5:1 or more.
  - The tooltip opens on hover and on focus (`tabIndex=0`), is linked with `aria-describedby`, and closes on Escape and blur.
  - Each member is a `section` region named by its `h2`. Each column is a `group` named by its `h3`, with an `ol` inside. The filter is a radio `fieldset` with a `legend`, and arrow keys work.
  - At 375 px the columns stack and there is no horizontal overflow (asserted).
- **Not found:** one code path covers both unknown and non-member projects, and e2e asserts that the `main` text is identical in both cases.
- **GC-12:** React text nodes only. `<b>` stays as literal text and creates no element.
- **Scope:** changes are limited to apps/web, tests/e2e, reports, the LEARNINGS entry and the ticket's Plan section. No tests were weakened. The `signin.spec` change only adds the GC-13 step 3 assertions.

## Test isolation verdict
This is not a blocker for CI stability today:
- Within its file, the GC-12 test runs last in serial mode, and its delete sits in `finally`.
- No other file reads Amara's lane or counts Harbor items.
- The tester's probe is already in a separate project.

Fix #1 is still worth doing this round. Without it, the first Harbor-writing spec in T-012 turns this into a flaky failure. The tester has already proved that this kind of failure happens.

## Checks
- [x] Matches the ticket's acceptance criteria and contracts. "No work yet" is implemented but not tested (#2).
- [x] Plan vs. what was built: matches the Plan section.
- [x] No out-of-scope changes
- [x] No weakened or deleted tests
- [x] Error, empty and permission states handled
- [x] No secrets, real names or client data (fictional seed names only)

## Cost
- see ledger
