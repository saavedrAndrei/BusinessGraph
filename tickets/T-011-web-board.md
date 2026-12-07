# T-011: Web: project board (read)

| Field | Value |
|---|---|
| Story | US-02, US-07 |
| Contracts | C-03 Board |
| Depends on | T-010 |
| Risk | medium |
| Security-relevant | yes (renders user text) |
| Budget | $5 · max 3 rounds |
| Branch | t011-web-board |

## Goal
The signed-in reader sees every member's done / now / next with phase chips, phase filter and freshness, and can answer the three status questions in under a minute.

## Acceptance criteria
- [ ] Rows per member ordered by name; Done / Now / Next columns; items ordered by position; phase chip on each item.
- [ ] Done items show "done N days ago" with the exact date on hover and focus.
- [ ] Phase filter (All / Phase 1 / Phase 2) keeps all rows; empty cells show "Nothing here"; empty project shows "No work yet".
- [ ] Row shows "updated <relative>" and a text **Stale** badge when stale.
- [ ] Not a member → "Project not found"; API failure → error banner with retry, last board kept.
- [ ] User text rendered as text only (GC-12 UI part); AA contrast; usable at 375 px.

## Golden cases that must pass
- GC-01, GC-02, GC-03, GC-08, GC-12 (UI part)

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm run test:e2e -- board
```

## Out of scope
- Editing controls (T-012)

## Plan (written by the implementer before coding)
- Files to touch: `apps/web/src/api/client.ts` (+ test: Board types, `listProjects`, `getBoard`), new `apps/web/src/time.ts` (+ test), new `apps/web/src/Projects.tsx` (picker / single project), new `apps/web/src/Board.tsx`, `Shell.tsx` (mount Projects), `App.tsx` (keep `/projects/:id` deep link), `styles.css`; `tests/e2e/board.spec.ts` (new), `tests/e2e/signin.spec.ts` (GC-13 step 3).
- Approach: TanStack Query `['projects']` and `['board', projectId]`. One project → board opens directly; else a picker of buttons; `/projects/:id` deep link (no router dep, `history.pushState`). The phase filter runs **client-side** on the full board (same semantics as `?phaseId=`: removes items, keeps lanes), so changing it needs no network call and can't lose the board. A Refresh button refetches; on failure TanStack keeps `data`, so the last board stays under an error banner with Retry. 404 → "Project not found" (same for unknown and non-member, D-016). Relative times from `board.generatedAt`, floored: <1 min "just now", <1 h "N minutes ago", <24 h "N hours ago", else "N days ago". Exact date tooltip in UTC, shown on hover and focus, `aria-describedby`, Escape closes. Structure: one `<section>` per member (region labelled by its `<h2>` name), three stage groups each with an `<h3>` and an `<ol>`; at < 48rem the 3 columns stack. React text nodes only.
- Tests to write first: `time.test.ts` (rounding edges, clock skew), client tests for the two reads; e2e `board.spec.ts`: GC-01, 02, 03, 08, 12 (probe added through the real `item.create` action as Amara, deleted after), not-found identical for non-member and unknown id, error banner + retry keeps board, tooltip hover + focus, keyboard filter (radios, no Enter on a select), 375 px no overflow; `signin.spec.ts` GC-13 step 3 asserts the Harbor board.
- Plan review needed: no (medium risk) → security review follows
