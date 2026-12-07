# T-009 review report (round 1, PLAN mode)

- Agent: reviewer (fresh context: read the ticket Plan, `reports/T-009-impl.md`, SPEC C-02/C-03/C-05/§5/GC-09..12/injection probe, D-008/D-013/D-016, `apps/mcp/src/*`, `packages/core/src/ontology/types.ts`, installed SDK `dist/esm/server/mcp.js`, T-014) · Date: 2026-12-07
- Verdict: **APPROVE**, with the minor suggestions below. No design problem that would be costly to undo.

## SDK claims checked against installed `@modelcontextprotocol/sdk@1.32.2`
- `registerTool(name, config, cb)` exists (`mcp.js:753`). Correct.
- Input validation runs before the handler and throws `McpError` "Input validation error: …", which becomes a plain-text `isError` result (`mcp.js:175, 216-233, 185-191`). Correct.
- Output validation is skipped when `isError` is set (`mcp.js:247`). A non-error result without `structuredContent` fails when an `outputSchema` exists (`mcp.js:250`). Correct.
- Thrown handler errors become `createToolError(err.message)` (`mcp.js:191`). So the plan's rule that handlers never throw is required, not optional. Correct.
- `InMemoryTransport` and `Client` are already used by the T-002 tests. Correct.

## Answers to the implementer's questions
1. **Accept the SDK input-validation text, and list it as a deviation.** Strict schemas (uuid ids, bounded names) give the model better JSON Schemas. The SDK text holds only Zod issue messages about model-supplied args, with no titles and no token. Add one test: a non-UUID `projectId` returns `isError: true` and the text does not contain the token.
2. **`ownerName` and `phaseName` are fine.** C-05 asks for "`actor.displayName` and phase names inlined on each item" without naming the fields. Record both names under "Interfaces created or changed" so T-014 and a later SPEC edit can adopt them.
3. **`INTERNAL` is correct.** C-02 is the closed code set C-05 points to. Inventing `UNAVAILABLE` would be a contract change. The fixed message ("unavailable or returned an unexpected response") already tells the model enough.
4. **The relative import is OK because it is test-only.** The build config excludes `*.test-helper.ts`, and adding a `@cg/api` export would mean touching `apps/api`, which is out of scope. Make `no-db-imports.test.ts` also fail when a non-test file imports `apps/api`, so the shortcut can't leak into runtime code. Note that `tsc --noEmit` for `apps/mcp` will now typecheck `apps/api` sources too. If that breaks because of the tsconfig `types`, report it rather than widening configs.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | `packages/core/src/ontology/types.ts:33` (plan §2, `list_projects`) | Core schemas are `z.strictObject`. `Project.pick({id,name})` stays strict, so parsing the raw API project (which has `orgId`) **fails** and every `list_projects` call would return `INTERNAL`. The same applies to the `Item.extend(...)` board schema: map first, then parse. Strict output schemas also make the MCP fail closed (`INTERNAL`) if the API ever adds a field. That is acceptable, but it should be deliberate. | Build the output object explicitly (`{ id, name }`; items with `ownerName`/`phaseName` added), then parse that object with the strict schema. Keep strictness, since it advertises `additionalProperties: false`. GC-10 and GC-11 will catch a regression. |
| 2 | minor | plan §7 `withLogging` (AC5) | Calls rejected by SDK input validation never reach the handler, so they aren't logged. AC5 says tool calls are logged. | Accept it and note it next to deviation Q1, or log from a thin wrapper around the transport `onmessage`/`tools/call`. Either is fine; just state which one. |
| 3 | minor | plan §6 test table | No test asserts that the token string is absent from **tool results and error text**. The plan only checks logs, config errors and stdout. | In `tools.test.ts`, collect every result text and the `structuredContent` JSON across the four tools, including the invalid-token and invalid-arg cases. Assert that none of it contains the token. |
| 4 | minor | plan §6 (D-016) | Hidden and missing are only implied to be identical. | Add an assertion that `get_project_board` (Internal Tools id) and `get_project_board` (random UUID) return byte-identical error text. Do the same for `get_item_history` (Priya's item vs. a random UUID). |
| 5 | minor | plan §2 `get_project_board` + `phaseName` | Two API calls per filtered request (board, then board with `?phaseId`). This is fine for R1 and keeps the API as the owner of filtering. Just confirm the second call's lanes and freshness come from the second response, not a merge of the two. | Use only the second response for the output. GC-11-style equality on the filtered board covers it. |

## Also checked (no finding)
- **No DB or secrets:** runtime imports only the pure-Zod `@cg/core` root (`index.ts` → ontology types, action schemas). The planned `no-db-imports` test enforces this. The token goes only in the `Authorization` header. `redirect: 'error'` stops the token from being forwarded, and a timeout is set. The URL comes only from env. Config failure goes to stderr with `exitCode = 1` and an empty-stdout test.
- **GC-12:** titles appear only as JSON values in `content[0].text` and `structuredContent`. Descriptions are static C-05 text plus the required sentence. Errors use fixed per-code messages (API `message`/`details` are never forwarded). Logs carry only `{tool,status,ms}`. The probe is tested verbatim and checked to be absent from descriptions, errors and stderr.
- **Name matching / inlining:** both use only the board the token already reads, with no by-name endpoint and no extra data. An ambiguous match returns `NOT_FOUND` (no guessing). An unauthenticated token fails before any name lookup.
- **AC/GC coverage:** AC1 → GC-09 list test · AC2 → config, no-db-imports and stdio tests · AC3 → text-equals-structuredContent and injection tests · AC4 → errors unit tests and invalid/revoked token on all 4 tools · AC5 → log test · AC6 → GC-09/10/11/12 named tests · AC7 → README with placeholders only.
- **Scope:** everything stays in `apps/mcp`, plus one `zod` pin and its lockfile line. Replacing T-002's zero-tools assertion is a contract change (0 → 4 tools), not a weakened test. The identity check and the stdio path are kept.
- **T-014 fit:** T-014 spawns this server over stdio against a real API, which matches `main.ts` + `StdioServerTransport` and the env config.

## Checks
- [x] Plan meets the ticket's acceptance criteria and contracts (C-05, C-02 codes, C-03 shapes, D-008, D-013, D-016)
- [x] Fits ARCHITECTURE: MCP goes through the API only, policy stays on the server, core stays framework-free and untouched
- [x] Tests named for every AC and GC-09/10/11/12
- [x] No out-of-scope changes planned
- [x] No weakened or deleted tests (zero-tools assertion replaced because the contract changed)
- [x] Error, empty, denied and unreachable states handled (`NOT_FOUND`, `UNAUTHENTICATED`, `INTERNAL`)
- [x] No secrets, real names or client data (README uses placeholders)

## Cost
- see ledger
