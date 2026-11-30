# GC-09: The agent cannot write
- Proves: US-08 (D-008)
- Setup: C-07 seed; Status Agent token
- Steps: (1) `POST /api/actions/item.create` with `Authorization: Bearer <agent token>` and a valid input for Ana's lane; (2) connect an MCP client to `apps/mcp` and list tools
- Expected: (1) `403 FORBIDDEN`, no item, no event; (2) exactly four tools: `list_projects`, `get_project_board`, `get_lane`, `get_item_history`
- How to run: `npm run test:golden -- GC-09` (API-level + in-process MCP client)
