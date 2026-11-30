# GC-05: Nobody can write to someone else's lane
- Proves: US-06
- Setup: C-07 seed, clock frozen at demo now; Kenji Sato session (API)
- Steps: (1) `POST /api/actions/item.move` moving Amara's "Design berth planning screen" to `done` with its current version; (2) `POST /api/actions/item.create` with Amara's `laneId`, Phase 2, title "Sneaky item", stage `next`
- Expected: both return `403 FORBIDDEN`; Amara's lane is unchanged (items, stages, versions, lastUpdatedAt); the event count is unchanged
- How to run: `npm run test:golden -- GC-05` (API-level)
