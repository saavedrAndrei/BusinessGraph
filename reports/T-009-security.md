# T-009 security report (round 1)

- Agent: security reviewer · Date: 2026-12-07
- Verdict: **PASS** (0 high, 0 medium, 2 low)
- Scope: `git diff main...HEAD -- apps/mcp package-lock.json`, mainly `api-client.ts`, `config.ts`, `errors.ts`, `log.ts`, `main.ts`, `schemas.ts`, `server.ts`, `tools.ts`.

## Findings
| # | Severity | Area | Issue | Fix |
|---|---|---|---|---|
| L1 | low | Token transport | `apps/mcp/src/config.ts:20` accepts any `http:` URL. If someone sets `CG_API_URL=http://<remote host>`, the bearer token is sent in cleartext on every call, and anyone on the network path could capture it and read the board. The URL comes only from the operator's env, so a model or item title can't trigger this. | Refuse plain `http:` unless the host is `localhost`, `127.0.0.1` or `::1`, or at least print a warning to stderr that doesn't include the token. |
| L2 | low | Response size | `apps/mcp/src/api-client.ts:42` reads the whole body with `res.text()` and sets no size limit. A broken or hostile API (or a misconfigured URL) could send a very large body and use up the process's memory within the 10 s timeout. The API is trusted, so the risk is small. | Reject responses whose `content-length` is over a cap (for example 5 MB), or count bytes while streaming and abort past the cap with `INTERNAL`. |

## Threats checked
- **Write capability: none.** The `ApiClient` interface has only `get`, and it hard-codes `method: 'GET'` (`api-client.ts:37`). Every path is a fixed `/api/...` template. `projectId` and `itemId` must be `z.uuid()` (`Item.shape.id`, core `types.ts:5`), and the URL is built with `encodeURIComponent`. A traversal value like `../actions/item.create` fails Zod validation before any fetch, and even without validation it would be encoded as `..%2Factions...`. The phase id and lane id used in follow-up calls come from API responses that are Zod-parsed as uuids and also encoded. Nothing ever calls `/api/actions/*`.
- **Host redirection: not possible from tool input.** The base URL comes only from env. Paths always start with `/api/`, so input can't change the host, user-info or scheme. `redirect: 'error'` stops the token from following a 3xx to another host.
- **Prompt injection (GC-12): contained.** Tool descriptions are static strings plus `DATA_NOTE`. Error results use fixed per-code messages (`errors.ts:18-27`), and API error messages and details are dropped (only a whitelisted `code` is mapped). User text appears only as values in `JSON.stringify(obj)` (`server.ts:41`). That escapes `"`, `\` and control characters, so a title can't close the JSON string or object or forge a second content block or tool result. Output is also re-parsed against strict schemas, so unexpected API fields are rejected (`INTERNAL`) instead of passed through. Per `reports/T-009-test.md`, `injection.test.ts` covers the SPEC probe title verbatim inside `title` only.
- **Token:** read once in `readConfig` and used only in the `Authorization` header (`api-client.ts:38`). The config error messages name the variable, never its value. Fetch failures become a bare `ToolError('INTERNAL')` that drops the original error, so a header or URL can't leak. The log line contains only `{tool,status,ms}` (`log.ts:17`). See L1 for cleartext transport.
- **Scope and enumeration (D-016):** each tool reads through the C-03 API with the agent token, so server-side policy decides what is visible. `get_lane` matches names only against lanes on a board the token can already read, and returns the same `NOT_FOUND` for "no such person", "not visible" and "ambiguous", so it can't be used to probe people outside the token's scope. An unknown `phaseName` also returns `NOT_FOUND`.
- **stdio hygiene:** `main.ts` writes only to stderr. The startup message and config errors contain no secrets, and the protocol uses `StdioServerTransport` on stdout. `stdio.test.ts` checks that stdout carries only protocol.
- **Input sizes:** ids are uuid-only. `phaseName` and `personName` are 1–200 characters. Response size isn't limited (L2).
- **Errors:** the handler wrapper never throws. Any exception that isn't a `ToolError` becomes `INTERNAL` with a fixed message, so no stack traces or internals are exposed.
- **Dependencies:** `@modelcontextprotocol/sdk` is pinned exactly at `1.32.2` and `zod` at `4.6.7`. It's the official MCP SDK and is needed for this ticket. `npm audit --omit=dev --audit-level=high` reports 0 vulnerabilities.
- **Privacy (VISION §5):** the tools return lane state that the board already shows. No per-person metrics, scores or rankings are added.

## Checklist
- [x] Permissions enforced on the server, not only in the UI (all reads go through the C-03 API policy; the MCP has no write path)
- [x] Individuals protected: team-level by default, individual by consent (VISION §5) (no new per-person metrics)
- [x] Input validation and injection (uuid and length-limited inputs, encoded paths, JSON-only user text, fixed error text)
- [x] Secrets: none in code, logs or client bundle (token only in header; L1 hardening)
- [x] New dependencies reviewed (name, maintainer, need) (MCP SDK 1.32.2 pinned, audit clean)
- [x] Audit: consequential actions are logged (no consequential actions; one stderr line per call)

## Cost
- Model: Claude Opus 5.5 · Tokens in/out: see ledger · Cost: see ledger
