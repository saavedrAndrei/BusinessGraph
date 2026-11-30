# GC-10: The agent sees only what its owner sees
- Proves: US-08 (D-016)
- Setup: C-07 seed; Status Agent token (owner Ana Ríos, not a member of "Internal Tools")
- Steps: (1) `GET /api/projects` with the agent token; (2) MCP `get_project_board` with the "Internal Tools" project id
- Expected: (1) only "Harbor Ops Rollout"; (2) tool error result with code `NOT_FOUND` (not `FORBIDDEN`), no project data in the response
- How to run: `npm run test:golden -- GC-10` (API-level + in-process MCP client)
