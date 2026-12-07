# T-011 implementation report (round 1)

- Agent: implementer · Branch: t011-web-board · Date: 2026-12-07
- Status: done

## Plan
Copied from the ticket's Plan section (written before code). No change during the build.

- Files: `apps/web/src/api/client.ts` (+ test), new `time.ts` (+ test), new `Projects.tsx`, new `Board.tsx`, `Shell.tsx`, `App.tsx`, `styles.css`; `tests/e2e/board.spec.ts` (new), `tests/e2e/signin.spec.ts` (GC-13 step 3).
- Data: TanStack Query `['projects']`, `['board', projectId]`. One project → board directly; else a picker. `/projects/:id` deep link without a router dependency.
- Filter runs client-side on the full board (same semantics as `?phaseId=`), so a filter change never hits the network. Refresh refetches; on failure TanStack keeps `data`, so the last board stays under an error banner with Retry.
- 404 → "Project not found", identical for unknown and non-member (D-016).
- Time from `board.generatedAt`, floored: < 1 min "just now", < 1 h "N minutes ago", < 24 h "N hours ago", else "N days ago". Exact date (UTC) tooltip on hover and focus, `aria-describedby`, Escape closes.
- Structure: one `<section>` per member labelled by its `<h2>`; three stage groups with `<h3>` + `<ol>`; columns stack below 48rem.
- Tests first: `time.test.ts`, client tests, e2e GC-01/02/03/08/12, not-found, error + retry, tooltip, keyboard, 375 px; GC-13 step 3.

## Done
- **Data.** `api.listProjects()` and `api.getBoard(projectId)` (C-03, id URL-encoded) with typed client copies of `Project/Phase/Lane/Item/Board`. `Projects.tsx`: 0 projects → message; 1 → board opens directly; > 1 → a picker of buttons that push `/projects/:id`. A deep link `/projects/:id` survives the session check (`App.tsx` no longer rewrites it to `/`).
- **Board.** Rows in the server's order (C-03 guarantees `actor.displayName` order; the e2e asserts it). Done / Now / Next columns, items in server position order, a "Phase N" chip on each item. Done items: "done N days ago", focusable (`tabIndex=0`) with `aria-describedby` → `role="tooltip"` showing "Done on YYYY-MM-DD HH:MM UTC"; opens on hover and focus, closes on leave, blur or Escape. Row: "updated <relative>" and a text **Stale** badge from the server's `freshness`.
- **Time.** Measured from `board.generatedAt`, never `Date.now()`. Every unit is **floored**: a seed item done "−5 days" reads "done 5 days ago" even though the seed ran a few seconds before the request; a future time (clock skew) reads "just now". Exact dates in UTC so all browsers show the same text.
- **Filter.** Radio group "Phase": All / Phase 1: Data foundation / Phase 2: Operator app (keyboard: arrow keys, no `<select>`, L-022). Filtering is client-side over the full board, so it is instant and can't lose the board; every lane stays. Empty cell → "Nothing here"; a board with no items at all → "No work yet".
- **Errors.** 404 → "Project not found" + "It doesn't exist or you aren't a member." (same for unknown and non-member; the e2e compares the whole `main` text). First-load failure → alert banner + Retry. Failed refresh → alert banner "… Showing the last board loaded." + Retry, board stays.
- **User text.** React text nodes only. No `dangerouslySetInnerHTML`, `innerHTML` or markdown anywhere in `apps/web/src` (grep). GC-12: probe title shows `<b>now</b>` as text, no `<b>` element, HTML is escaped.
- **Structure / a11y choice.** Sections + headings + ordered lists, not a table: a table can't reflow to 375 px without horizontal scroll or losing its header association, while sections let screen-reader users jump member to member (h2) and stage to stage (h3), and each stage is a labelled `group`. Columns sit side by side from 48rem, stacked below. Colors checked for AA on white/near-white: text #1a1a1a, secondary #4a4a4a/#3d3d3d, chip #0b3a66 on #e3ecf6, Stale #5c3700 on #fff4d6, error #a10000, tooltip #fff on #1a1a1a. Focus ring is the existing 3px `:focus-visible` outline. Touch targets ≥ 2.75rem for buttons/radio labels.
- **GC-13 step 3** (T-010 deviation closed): after sign-in the e2e asserts the "Harbor Ops Rollout" heading and Kenji's row.

## Files changed
- `apps/web/src/api/client.ts`, `apps/web/src/api/client.test.ts`
- `apps/web/src/time.ts`, `apps/web/src/time.test.ts` (new)
- `apps/web/src/Board.tsx`, `apps/web/src/Projects.tsx` (new)
- `apps/web/src/Shell.tsx`, `apps/web/src/App.tsx`, `apps/web/src/styles.css`
- `tests/e2e/board.spec.ts` (new), `tests/e2e/signin.spec.ts`
- `tickets/T-011-web-board.md` (Plan), `reports/T-011-impl.md`, `docs/LEARNINGS.md` (L-023)

No new dependencies. No changes to `package.json`, `package-lock.json`, `scripts/` or the Playwright config.

## Interfaces created or changed
- `api.listProjects(): Promise<Project[]>`, `api.getBoard(projectId): Promise<Board>`; exported types `Stage, Freshness, Project, Phase, Lane, Item, BoardLane, Board`.
- `boardKey(projectId)` query key (`['board', id]`) and `PROJECTS_KEY` (`['projects']`), for T-012 to invalidate after actions.
- `relativeTime(iso, nowIso)`, `exactDate(iso)` in `apps/web/src/time.ts`.
- Web route `/projects/:id` (client-side only).

## Deviations from spec
None. Notes for the coordinator:
- The UI filters by phase client-side instead of calling `?phaseId=`; the result is identical by C-03's definition (remove items, keep lanes). The API parameter is unchanged.
- **GC-12 probe setup:** no test-only env flag or setup route exists in the API, and I added none. The e2e adds the probe through the real product action `POST /api/actions/item.create` signed in as Amara (owner of the lane, exactly C-07's probe: Amara's Next, P2), then deletes it with `item.delete` in a `finally`. Board tests run serially in one worker with GC-12 last. Side effect while the API lives: Amara's `lastUpdatedAt` becomes "now" (no assertion depends on it). If the coordinator prefers a seed flag, that is an API change for another ticket.

## Self-verification
| Check | Command | Result (pasted output summary) |
|---|---|---|
| Web unit tests | `npm test -w apps/web` | 2 files, 19 passed (7 new: 5 time, 2 client) |
| Board e2e (run 1) | `npm run test:e2e -- board` | 1 failed (my item count 14, C-07 has 12), 9 not run, 10 passed |
| Board e2e (run 2) | `npm run test:e2e -- board` | **20 passed** (10 board incl. GC-01/02/03/08/12, plus signin with GC-13 step 3) |
| verify.sh (run 1) | `scripts/verify.sh` | FAIL at lint: Prettier on 3 new files → `npx prettier --write` |
| verify.sh (run 2) | `scripts/verify.sh` | **verify: OK** · typecheck ok · lint ok · core 148 passed / 2 skipped · api 98 / 1 skipped · mcp 39 / 2 skipped · web 19 · build ok · e2e 20 passed |
| No raw HTML sinks | Grep `dangerouslySetInnerHTML|innerHTML` in `apps/web/src` | only the comment in `Board.tsx` saying they are not used |

Tests added: 7 unit + 10 e2e (+ 2 assertions in GC-13).

## Open issues
- Not covered by e2e because the C-07 seed can't produce them without new setup: the multi-project picker (every seed person is in exactly one project) and "No work yet" (done items can't be deleted). Both are simple branches; the tester may want unit coverage with a DOM test env (none installed; I didn't add one).
- `playwright test board` also runs the sign-in specs on this setup (20 tests); harmless.
- Not verified on Linux CI yet (L-022): the keyboard test uses arrow keys on radios and Tab, no Enter on a `<select>`.

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)
- L-023: wrong seed item count in a new e2e assertion (14 vs 12), and Prettier not run before the first gate. Fixed without weakening any assertion.

## Cost
- see ledger
