# @cg/mcp: Company Graph MCP server (stdio, read-only)

An MCP server named `company-graph` with four read-only tools (SPEC C-05):

| Tool | Input | Returns |
|---|---|---|
| `list_projects` | `{}` | `{ projects: [{ id, name }] }` |
| `get_project_board` | `{ projectId, phaseName? }` | the C-03 board; each item also has `ownerName` and `phaseName` |
| `get_lane` | `{ projectId, personName }` (case-insensitive exact name) | the C-03 lane response |
| `get_item_history` | `{ itemId }` | `{ item, events }` |

Every tool calls the Company Graph API with an agent token. The server has no database access
and no write tools. Agent tokens are read-only anyway (writes get `403`).

Results: one `text` block with JSON plus the same object as `structuredContent`. Errors:
`isError: true` with `{ code, message }` (C-02 codes, fixed messages). Each call writes one line
`{"tool","status","ms"}` to stderr. stdout carries only the MCP protocol.

## Configuration

| Env var | Meaning |
|---|---|
| `CG_API_URL` | Base URL of the API, e.g. `http://127.0.0.1:8787` |
| `CG_AGENT_TOKEN` | The Status Agent token (`cg_agent_…`), printed once by `npm run demo:reset` or by the local dev API |

If either is missing or invalid, the server prints which one to stderr and exits with code 1.

**The token is a secret.** Put it only in your MCP client's local config. Never commit it.

## Build and run

```bash
npm run build -w apps/mcp          # → apps/mcp/dist/main.js
CG_API_URL=http://127.0.0.1:8787 CG_AGENT_TOKEN=<token> npm run dev -w apps/mcp
```

## Claude Desktop

`claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "company-graph": {
      "command": "node",
      "args": ["/absolute/path/to/repo/apps/mcp/dist/main.js"],
      "env": {
        "CG_API_URL": "http://127.0.0.1:8787",
        "CG_AGENT_TOKEN": "<token printed by demo:reset>"
      }
    }
  }
}
```

## Claude Code

```bash
claude mcp add company-graph \
  --env CG_API_URL=http://127.0.0.1:8787 \
  --env CG_AGENT_TOKEN=<token printed by demo:reset> \
  -- node /absolute/path/to/repo/apps/mcp/dist/main.js
```

Then ask, for example: "What is everyone working on in Harbor Ops Rollout?"
