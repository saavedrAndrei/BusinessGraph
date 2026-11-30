# GC-14: Demo reset restores the seed exactly
- Proves: US-09
- Setup: C-07 seed, then the GC-04 changes applied (Kenji's "Validate berth IDs" in Done); `DEMO_MODE=true`
- Steps: run `npm run demo:reset`; read the Harbor board as Ana Ríos; read the event log
- Expected: the board equals C-07 exactly ("Validate berth IDs" gone, all stages, phases, done dates and Lucas stale as seeded); the event log contains only seed events; a new agent token is printed once; with `DEMO_MODE` unset the command refuses and changes nothing
- How to run: `npm run test:golden -- GC-14` (script + API-level)
