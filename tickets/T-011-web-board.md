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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
