# GC-11: MCP board matches the API board
- Proves: US-08
- Setup: C-07 seed, clock frozen at demo now; Ana Ríos session and Status Agent token
- Steps: call `GET /api/projects/<Harbor id>/board` as Ana; call MCP `get_project_board` for Harbor as the agent
- Expected: same lanes, items (ids, titles, stages, phases, positions, doneAt) and freshness values; differences allowed only in inlined display/phase names and `generatedAt`
- How to run: `npm run test:golden -- GC-11` (API-level + in-process MCP client)
