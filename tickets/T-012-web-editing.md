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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
