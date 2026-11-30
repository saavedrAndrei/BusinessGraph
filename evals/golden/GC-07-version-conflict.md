# GC-07: Stale version is rejected
- Proves: US-04
- Setup: C-07 seed, clock frozen at demo now; Kenji Sato session
- Steps: read "Backfill 2025 shipments" and note its version v; (1) `item.move` to `done` with version v; (2) repeat `item.move` to `next` with version v
- Expected: (1) `200`; (2) `409 VERSION_CONFLICT`; the item stays in Done; exactly one move event was written
- How to run: `npm run test:golden -- GC-07` (API-level)
