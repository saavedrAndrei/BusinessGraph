# T-012 review report (round 1)

- Agent: reviewer (fresh context: read only the ticket, spec sections and the diff) · Mode: code · Date: 2026-12-07
- Verdict: NO BLOCKERS (APPROVE). Security is reviewed separately by security-reviewer on this branch.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | apps/web/src/LaneEditor.tsx:258-265 | After a **failed** move, the menu is already closed with `close(false)` and the trigger was disabled while pending, so focus falls to `<body>`. Keyboard users lose their place, and the 409 alert is announced without a focus target. | On `status === 'failed'`, move focus back to the Move trigger, or to the `li` if it still exists. For example, pass a `refocusTrigger` callback from `MoveMenu`, or set `refocus.current = 'move'`. |
| 2 | minor | apps/web/src/LaneEditor.tsx:267-275 | Same issue after a failed delete (`setConfirming(false)`): the confirm group unmounts and focus is lost. | Set `refocus.current = 'delete'` in the failure branch. After a 404, when the item is gone, fall back to `addTitle`. |
| 3 | minor | tests/e2e/editing.spec.ts:135-165 | GC-06 deliberately leaves "Build data quality checks" in Now. With CI `retries: 1` and `mode: 'serial'`, a flake anywhere in the file retries the whole file, and the GC-06 test then fails on retry because the item is no longer in Done. The retry can't recover. Local runs aren't affected because each run starts a fresh API. | Move the item back to Done in a `finally` block. Its history keeps the done→now event that the assertion needs, and the file becomes idempotent within one API lifetime. |
| 4 | minor | apps/web/src/editing.ts:33-41 | `429` and other unexpected 4xx codes fall through to `err.message`. This is acceptable: C-02 says `RATE_LIMITED` only applies to sign-in, so action calls shouldn't receive it. A `401` shows a message but doesn't redirect to sign-in. | Optional: send 401 through the existing session-expiry path, i.e. invalidate the session query. |
| 5 | minor | playwright.config.ts:24-38 | The "8787 already in use" clash comes from the fixed `API_PORT` combined with `reuseExistingServer: false` (from T-010). T-012 doesn't add it. It only makes the e2e run longer, which widens the overlap window when two worktrees verify at the same time. Re-runs are safe: every run fails fast or starts a fresh in-memory API, so no state carries over. | Follow-up ticket, outside T-012: derive `API_PORT` from an env var such as `CG_E2E_API_PORT`, so parallel worktrees can use different ports. |

## What I checked
- **C-02 inputs:** `client.ts` sends exactly `{ laneId, phaseId, title, stage }`, `{ itemId, title, version }`, `{ itemId, toStage, version }` and `{ itemId, version }` inside `{ input }` through the CSRF `request` helper. Unit tests cover these payloads.
- **Error mapping:**
  - 400: title errors are shown inline (`aria-invalid` and `aria-describedby`). Other 400s show the server message.
  - 403, 404, 409 and 422: the board is refreshed (`needsRefresh`), then the right text appears. 409 shows "This item changed, try again". 422 shows the server message.
  - 5xx and network errors: "Couldn't save, try again", with the input kept (e2e covers both, including an abort).
  - 429: not reachable for actions per C-02.
- **Double submit:** a `busy` ref blocks re-entry before React re-renders. This is the real guard; `disabled` only adds to it. E2E checks Enter×2 plus a forced click with a slow route (1 POST), and a double click with a 400 ms delay. Both count POSTs or verify through the API.
- **Refresh:** there is no optimistic update. `invalidateQueries(boardKey)` is awaited before success, and the e2e checks "updated just now" after add, move and delete. `boardKey` was extracted to stop a circular import, and the export path is unchanged.
- **Own row only:** controls render only when `lane.actorId === session.id`. E2E checks that other rows contain zero buttons and textboxes, for both Kenji and Ana. Ownership is still enforced by the server (GC-05).
- **Accessibility:**
  - The move menu follows the WAI-ARIA menu-button pattern: `aria-haspopup`, `aria-expanded`, `aria-controls`, roving focus, Escape refocuses the trigger, Tab closes the menu.
  - Rename: Enter saves, Escape cancels, and focus returns to Rename.
  - Delete confirm focuses Cancel, and Escape cancels.
  - Focus follows a moved item into its new column.
  - The only gaps are focus after a failure (#1, #2).
- **375 px:** both specs assert no horizontal overflow, and the menu stays inside the viewport.
- **GC-04 and GC-06 through the UI:** both covered, including event-history assertions. Done items have no Delete control and can move back.
- **E2E isolation:**
  - The `editing` project depends on `chromium`, so read-only specs finish before any write.
  - Kenji's spec and Ana's spec write to different lanes, so the two files can safely run in parallel workers.
  - Every added item is removed in a `finally` block. GC-06 is the only state change left behind, and only for the lifetime of that API.
  - `reuseExistingServer: false` on the API means every run starts a fresh PGlite seed, so a local re-run without an API restart is safe.
- **Scope:** changes are limited to `apps/web`, `tests/e2e`, the Playwright config, reports, the ticket Plan section and the L-026 entry in LEARNINGS. Nothing is out of scope, and no tests were weakened or deleted.
- **Not run by me:** `scripts/verify.sh` and the e2e suite. I relied on `reports/T-012-test.md` for pass evidence. Findings #3 and #5 come from reading the config, not from a reproduction.

## Checks
- [x] Matches the ticket's acceptance criteria and contracts
- [x] Plan vs. what was built: matches the Plan section (mutation per lane, ref guard, no optimistic update, menu pattern, focus targets)
- [x] No out-of-scope changes
- [x] No weakened or deleted tests
- [x] Error, empty and permission states handled (focus after failure is minor, #1 and #2)
- [x] No secrets, real names or client data (fictional seed names only)

## Cost
- see ledger
