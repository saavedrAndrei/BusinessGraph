# GC-04: Owner adds an item and moves it to done
- Proves: US-03, US-04
- Setup: C-07 seed, clock frozen at demo now; Kenji Sato signed in
- Steps: in Kenji's row add "Validate berth IDs" (Phase 2, Next); move it Next → Now; move it Now → Done
- Expected: the item ends in Kenji's Done column showing "done just now"; exactly 3 new events, all by Kenji: `item.create`, `item.move` (next→now), `item.move` (now→done); Kenji's row shows "updated just now"; no other lane changes
- How to run: `npm run test:golden -- GC-04` (Playwright + event log check)
