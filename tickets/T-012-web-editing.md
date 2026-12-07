# T-012: Web: add, move, rename and delete my items

| Field | Value |
|---|---|
| Story | US-03, US-04, US-05 |
| Contracts | C-02 (client side); D-012 |
| Depends on | T-011 |
| Risk | medium |
| Security-relevant | yes |
| Budget | $5 · max 3 rounds |
| Branch | t012-web-editing |

## Goal
An owner can add an item and move it next → now → done in under 30 seconds, fix titles, and delete items that aren't done, only in their own row.

## Acceptance criteria
- [ ] Add form in own row only: title, phase, stage; Enter submits; double-submit creates one item; validation errors inline with input kept.
- [ ] Move via a keyboard-accessible menu (Move to Next / Now / Done); done items can move back.
- [ ] Rename inline; delete with confirm for next/now only; no delete control on done items.
- [ ] On success the board refreshes and the row shows "updated just now"; on `409` the board refreshes and shows "This item changed, try again"; on server error input is preserved.
- [ ] E2E covers GC-04 and GC-06 through the UI.

## Golden cases that must pass
- GC-04, GC-06

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm run test:e2e -- editing
```

## Out of scope
- Drag and drop
- Reordering within a column

## Plan (written by the implementer before coding)
- Files to touch: `apps/web/src/api/client.ts` (+test: 4 action methods), new `apps/web/src/editing.ts` (+test: title validation, error → message), new `apps/web/src/LaneEditor.tsx` (add form, item controls: move menu, rename, delete confirm), `apps/web/src/Board.tsx` (owner check via session, render controls in own row only), `styles.css`, `tests/e2e/editing.spec.ts`, `playwright.config.ts` (editing project runs after the read-only specs).
- Approach: one TanStack mutation per lane; a ref guards re-entry (double Enter/click = one request); controls disabled while pending; on settle the board query is invalidated and awaited (no optimistic update). Body field is `version` (C-02). 409 → refetch + "This item changed, try again"; 5xx/network → "Couldn't save, try again", input kept; 422/other 4xx → server message. Move menu = button with `aria-haspopup="menu"` + `role=menu` of `menuitem`s, arrow keys/Escape; focus goes to the moved item after refetch, back to the trigger after rename/cancel, to the add-title field after delete.
- Tests to write first: unit (client action calls carry CSRF and `{ input }`; validateTitle; saveErrorText), e2e editing.spec (GC-04, GC-06, no controls in Amara's row, double submit = 1, real 409, 500 keeps input, inline validation, rename Enter/Escape, delete confirm).
- Plan review needed: no (medium risk) → reviewed by: n/a
