# GC-08: Stale lanes and empty cells are visible
- Proves: US-02, US-07
- Setup: C-07 seed, clock frozen at demo now, `STALE_AFTER_DAYS=3`; Ana Ríos signed in
- Steps: open the Harbor Ops Rollout board (all phases)
- Expected: Lucas Weber's row shows a text "Stale" badge and "updated 5 days ago"; Ana, Amara and Kenji show no Stale badge; Lucas's Next cell shows "Nothing here"
- How to run: `npm run test:golden -- GC-08` (Playwright)
