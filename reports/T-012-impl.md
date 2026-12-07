# T-012 implementation report (round 1)

- Agent: implementer · Branch: t012-web-editing · Date: 2026-12-07
- Status: done

## Plan
(Written before code, also in the ticket.)
- Files: `apps/web/src/api/client.ts` (+test: 4 action methods), new `apps/web/src/editing.ts` (+test), new `apps/web/src/LaneEditor.tsx`, `apps/web/src/Board.tsx`, `styles.css`, `tests/e2e/editing.spec.ts`, `playwright.config.ts`.
- Approach: one write at a time per lane, guarded by a ref and disabled while pending. On settle, invalidate and await the board query (no optimistic update). The body field is `version` (C-02). 409 → refetch + "This item changed, try again". 5xx/network → "Couldn't save, try again" with the input kept. 422 and other 4xx → the server's message. Move uses a keyboard menu button. Focus goes to the moved item after the refetch, back to the trigger after rename or cancel, and to the add-title field after a delete.
- Tests first: unit tests (client actions, validateTitle, saveErrorText). e2e editing.spec: GC-04, GC-06, no controls in other rows, double submit, real 409, 500 keeps input, inline validation, rename, delete confirm, 375 px.
- Change during build: added `boardKey.ts` so `LaneEditor` doesn't import `Board` (no import cycle). `Board` re-exports `boardKey`.

## Done
- **Ownership:** a row is editable only when `lane.actorId` equals the session actor from `GET /api/session` (the existing `useSession` query). Other rows render exactly as before: no buttons, no inputs. The server still enforces GC-05.
- **Add:** a form at the bottom of your own row. Fields: "New item title", "Phase" (`Phase N: name`) and "Stage" (Next default). Enter submits. A `busy` ref blocks re-entry before React re-renders, and Add is disabled while saving, so double Enter or double click sends 1 request. The title is trimmed and must be 1–200 characters. A failure shows inline under the field (`aria-invalid`, `aria-describedby`) and keeps the text. A server 400 with `details.title` maps to the same inline error.
- **Move:** a menu button `Move <title>` (`aria-haspopup="menu"`, `aria-expanded`). Enter, Space or ArrowDown opens it, focus goes to the first entry, ArrowUp/Down/Home/End move, Escape closes and refocuses the trigger, and Tab or blur closes it. Entries are Move to Next / Now / Done minus the current stage, so done items can move back. The request sends `version`.
- **Rename:** inline. Enter saves, Escape or Cancel restores the title, and focus returns to Rename (ref + effect).
- **Delete:** next/now only. A confirm group `Delete "<title>"?` offers Confirm delete and Cancel (Cancel has focus first; Escape cancels). Done items get no Delete control (GC-06). If the server returns 422, its message shows in the lane alert.
- **Results:** on success, the board query is invalidated and awaited, so the row shows "updated just now" from the server's `lastUpdatedAt`. On 409/403/404/422, the board refreshes and the message appears in a lane `role="alert"`. On 5xx or network failure, there's no refetch, the input is kept and "Couldn't save, try again" shows.
- **CSS:** secondary/danger buttons, the add form wraps at 375 px, items get a focus outline, and an `sr-only` label for the rename field. Text colours reuse the existing AA palette.

## Files changed
- `apps/web/src/api/client.ts`: `createItem`, `renameItem`, `moveItem`, `deleteItem` (POST `/api/actions/:name`, `{ input }`, CSRF through the existing `request`)
- `apps/web/src/api/client.test.ts`: +2 tests
- `apps/web/src/editing.ts`, `editing.test.ts` (new, 7 tests)
- `apps/web/src/LaneEditor.tsx` (new): `useLaneEditor`, `LaneAlert`, `AddItemForm`, `OwnItem`, `MoveMenu`
- `apps/web/src/boardKey.ts` (new), `apps/web/src/Board.tsx`, `apps/web/src/styles.css`
- `tests/e2e/editing.spec.ts` (new, 9 tests), `playwright.config.ts`
- `tickets/T-012-web-editing.md` (Plan), `docs/LEARNINGS.md` (L-026)

## Interfaces created or changed
- Web client: the 4 action methods above. `boardKey` moved to `boardKey.ts` and is still exported from `Board.tsx`.
- Playwright: there are now 2 projects. `chromium` covers every spec except editing. `editing` runs `editing.spec.ts` with `dependencies: ['chromium']`.

## Isolation
The e2e API is **one shared in-memory PGlite API per Playwright run** (`reuseExistingServer: false`, so each run starts from a fresh seed). The editing specs live in their own project that depends on the read-only project, so they start only after every read-only spec has finished. Inside the file the tests run serially. They remove what they add: the GC-04 item goes back to next and is deleted through the API in `finally`, the double-submit probe is deleted, and the 409 and rename tests restore their titles. The one exception is GC-06's "Build data quality checks", which stays in Now, because the rule is exactly that done items can't be deleted. Nothing runs after it, and the next run reseeds. Note: `npm run test:e2e -- editing` also runs the dependency project in full (Playwright behaviour, skip with `--no-deps`), so it takes the same ~10 s as the full suite.

## Deviations from spec
- None against SPEC. The brief says `expectedVersion`, but C-02 names the field `version`, and that's what is sent (SPEC wins).

## Self-verification
| Check | Command | Result |
|---|---|---|
| verify.sh (run 1) | `scripts/verify.sh` | FAIL: lint (deprecated `FormEvent`, an unnecessary assertion, unsafe member access in the spec). Fixed. |
| verify.sh (run 2) | `scripts/verify.sh` | FAIL at e2e: editing test expected 5 Move buttons (C-07: 4). Fixed the test count (L-026). |
| Ticket check | `npm run test:e2e -- editing` | FAIL: rename focus not returned after save. Fixed the product code (ref + effect, L-026). |
| verify.sh (final) | `scripts/verify.sh` | **verify: OK**. Typecheck, lint, Prettier OK. Unit: core 148, api 98, mcp 41, web 28, eval-agent 49 passed. Build OK. e2e **35 passed** (full run 1). |
| Full e2e run 2 | `npm run test:e2e` | **35 passed** (10.3 s) |
| Ticket check | `npm run test:e2e -- editing` | **35 passed** (9 editing + 26 dependency) |

Tests added: 9 web unit tests (2 client + 7 editing) and 9 e2e tests.

## Open issues
- The double-submit test drives Enter twice plus a forced click on the disabled Add button, with a 500 ms delay on the create route. Real CI timing may differ, but the guard is a synchronous ref, so it doesn't depend on timing.
- There's no history UI (out of scope). GC-04 and GC-06 history is checked through `GET /api/items/:id/history` with the page's session.
- Only verified in Chromium on macOS. Linux CI is unverified (see L-022; no Enter on a native `<select>` is used).

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)
- L-026: wrong seed count in the test (5 → 4). Focus after an async rename used a microtask; replaced with ref + effect.

## Cost
- see ledger

## Round 2 (fix review minors)
Plan: keep the change narrow. Make every editing e2e test leave the seeded state as it found it, refocus after failed move and delete, send a 401 during an action to sign-in, and show a generic message for unmapped errors.
- **CI retry safety:** the GC-06 test now moves the item back to Done in `finally` through `page.request`. The rename test restores the seeded title in `finally`. The other tests already cleaned up. Updated the file header.
- **Focus after failure:** after a failed move, focus returns to the Move trigger, and after a failed delete it returns to Delete. On a 404 the item has already been refetched away, so focus goes to Add. If the target button is gone, focus falls back to the item. New e2e assertion: after the 409 move, the Move trigger has focus.
- **401 during an action:** `run` sets the session query to null, the same path `main.tsx` uses, so the shell shows sign-in.
- **Security L1:** `saveErrorText` shows the server's message only for `RULE_VIOLATION` (C-02). Every other unmapped status gets "Couldn't save, try again". New unit test for this.

Checks (round 2):
- `scripts/verify.sh`: **pass**. Covers typecheck, lint, unit tests (web 29/29) and build. Its e2e step passed 41/41, which counts as full e2e run 1.
- `npm run test:e2e`, run 2: **41/41 pass**. Full e2e: **2/2**.
- `npx playwright test --retries=1 --repeat-each=2 --project=editing`, default 5 workers: **52 passed, 4 flaky, 0 failed**. The failures came from the two repeat copies of the same serial file running in parallel workers against the one shared API, so both copies' "Validate berth IDs" and "Tester dblclick probe" items existed at once. Every failure then passed on retry, which shows the cleanup leaves the state ready for a rerun.
- The same command with `--workers=1`: **56/56 pass**, no retries.

Deviations from spec: none. Left: the fixed API port, a follow-up as the brief says.
