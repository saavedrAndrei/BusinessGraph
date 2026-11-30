# GC-06: Done items can be moved back but not deleted
- Proves: US-04, US-05 (D-012)
- Setup: C-07 seed, clock frozen at demo now; Kenji Sato session
- Steps: (1) `item.delete` on "Build data quality checks" (done) with its current version; (2) `item.move` the same item to `now`; (3) read its history
- Expected: (1) `422 RULE_VIOLATION` with `details.rule = "done_items_cannot_be_deleted"`, item still in Done, no event; (2) `200`, item in Kenji's Now; (3) history shows the original move into done and the new move done→now. In the UI, no delete control is shown on done items
- How to run: `npm run test:golden -- GC-06` (API-level + Playwright check for the missing control)
