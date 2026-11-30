# T-009: Read-only MCP server (stdio)

| Field | Value |
|---|---|
| Story | US-08 |
| Contracts | C-05; D-008, D-013 |
| Depends on | T-008 |
| Risk | high (agent surface) |
| Security-relevant | yes |
| Budget | $10 · max 3 rounds |
| Branch | t009-mcp-server |

## Goal
Claude connects to `apps/mcp` over stdio and can call exactly four read tools that go through the API with the agent's token.

## Acceptance criteria
- [ ] Server name `company-graph`; tools `list_projects`, `get_project_board`, `get_lane`, `get_item_history` with the inputs, outputs and descriptions in C-05 (official MCP TypeScript SDK, current version).
- [ ] Tools call the API using `CG_API_URL` and `CG_AGENT_TOKEN`; no database access or credentials in `apps/mcp`.
- [ ] Outputs: one text block of JSON + `structuredContent`; titles only inside JSON fields; descriptions say titles are user data.
- [ ] API errors map to `isError: true` with `{ code, message }`; invalid token → `UNAUTHENTICATED` on every tool.
- [ ] Tool calls logged to stderr (tool, status, ms).
- [ ] In-process MCP client tests prove GC-09 (tool list), GC-10, GC-11, GC-12 (MCP part).
- [ ] `apps/mcp/README.md` shows the Claude Desktop / Claude Code config snippet.

## Golden cases that must pass
- GC-09, GC-10, GC-11, GC-12

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm test -w apps/mcp
```

## Out of scope
- Write tools, remote HTTP transport, OAuth
- Agent eval runner (T-014)

## Plan (written by the implementer before coding)
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
