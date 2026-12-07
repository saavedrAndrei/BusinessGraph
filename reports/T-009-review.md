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

---

# T-009 review report (round 1, CODE mode)

- Agent: reviewer (fresh context: diff `main...HEAD`, `apps/mcp/src/{tools,server,errors,api-client,schemas}.ts`, `tools.test.ts`, `no-db-imports.test.ts`, `server.test.ts`, SPEC C-05/US-08/§7 AQ table, then `reports/T-009-test.md` and the impl report's Deviations) · Date: 2026-12-07
- Verdict: **APPROVE / NO BLOCKERS**. 0 blockers, 0 major, 3 minor.
- `scripts/verify.sh` re-run by me on this branch: **verify: OK** (typecheck, lint, core 148, api 98, mcp 41 tests, build, e2e 1/1).

## Plan findings: are they applied?
| Plan # | Status | Evidence |
|---|---|---|
| 1 build, then parse | Applied | `tools.ts:74-76` maps `{id,name}` and then parses `ListProjectsOutput`. `tools.ts:45-63` inlines names and then parses `BoardOutput`. The GC-10 test (`tools.test.ts:106-112`) gets real data back. |
| 2 logging gap | Documented | Impl report, Deviations, last sentence of the first bullet, plus Open question line 142. |
| 3 token absent | Applied | `tools.test.ts:277-278` checks all 4 tools' results and logs. `:242` covers the invalid token. `:282-301` passes the token *as an argument* and checks that the SDK validation text does not echo it. |
| 4 hidden == missing | Applied | `tools.test.ts:122-134` deep-equals the hidden and missing results for `get_project_board` and `get_lane`, and across both tools. (`get_item_history` hidden vs. missing is not asserted directly. The API's D-016 handling covers it and the uniform `NOT_FOUND` text makes it equal by construction, so no finding.) |
| 4b no-imports extended | Applied | `no-db-imports.test.ts:15-21` blocks `../`, `apps/api|web`, `@cg/api`, `@cg/core/*`, `packages/core` and DB libs. The rule self-tests at `:28-44`. |
| 5 second board response only | Applied | `tools.ts:91` replaces `board` with the second response, and nothing is merged. |

## C-05 contract fit
- **Names and inputs** match exactly (`tools.test.ts:61,79-89`). There are no write tools, and every tool has `readOnlyHint` set.
- **Descriptions** are the exact C-05 text plus the required data-note sentence (`tools.ts:68,80-82,97,109`), and the test asserts them verbatim.
- **Outputs:** one text block whose JSON equals `structuredContent` (`server.ts:41`, asserted in `expectOk` on every success). `list_projects` returns `{projects:[{id,name}]}`. The board is the C-03 Board, with `ownerName`/`phaseName` on every item. `get_lane` and `get_item_history` return the C-03 shapes unchanged and deep-equal the API (`tools.test.ts:204,222`). `ownerName`/`phaseName` are recorded under Interfaces (impl report line 125).
- **Errors:** a non-2xx response maps to the C-02 envelope code if it is valid, otherwise to a status map, otherwise to `INTERNAL` (`errors.ts:53-61`). A network failure, timeout or redirect gives `INTERNAL` (`api-client.ts:43-45`), and a non-JSON 2xx also gives `INTERNAL` (`:48`). Messages are fixed per code, and the API's message and details are never forwarded. Every handler error goes through `call()` (`server.ts:42-46`), so nothing reaches the SDK's `err.message` path. `server.test.ts` proves this: a thrown `boom` gives `INTERNAL` and the text does not contain "boom".

## Deviation (SDK plain-text input validation)
Clear enough for Andrei to approve. Impl report Deviations bullet 1 says what happens (SDK text, not `{code,message}` JSON), when (non-uuid id, missing field, name over 200 characters), why (strict schemas run before the handler), what is tested (no token and no title in the text), and the side effect (no stderr log line). It is also flagged "needs Andrei's approval at merge". Recommendation: approve it. The alternative (loose schemas) would give the model weaker JSON Schemas.

## get_lane matching (advice, not blocking)
`sameName` (`tools.ts:33-36`) compares the NFC-normalized, trimmed, lower-cased **full display name**, so `kenji` gives `NOT_FOUND` and `ana rios` (no accent) gives `NOT_FOUND`. That is a faithful reading of C-05's "case-insensitive exact match". **Eval risk:** AQ-01 ("What did Kenji finish in Phase 1?") invites `get_lane({personName:"Kenji"})` and `get_project_board({phaseName:"Phase 1"})`. Both return `NOT_FOUND`, because the phase is named "Data foundation". A capable model usually recovers by calling `get_project_board` without a filter, but each miss costs a turn and adds flakiness to T-014. Options for Andrei (a SPEC decision, not T-009 scope): (a) keep it as is and let T-014 measure it; (b) amend C-05 so a **unique** case-insensitive first-name or prefix match is accepted, and an ambiguous one still returns `NOT_FOUND`; (c) add "use the full name from get_project_board" to the input field's `.describe()`. That changes no C-05 description text, but it is still a small contract addition. My preference is (a) now and (b) if AQ-01 misses in T-014.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | `reports/T-009-impl.md:143`, `apps/mcp/src/read-tools.test-helper.ts:1-2` | Stale notes. The impl report says `zero-tools.test-helper.ts` "keeps its historical name (can't delete files headless)", but the diff deletes it (`D`) and adds `read-tools.test-helper.ts`. That file's header still says "Historical file name from T-002 … Rename/delete when convenient." | Remove the line from the impl report and replace the helper's header comment with a one-line purpose statement. |
| 2 | minor | `apps/mcp/src/tools.ts:23,84,98` | `phaseName` and `personName` have no `.describe()`, so the model sees only `string` with min/max lengths. Given the exact-match rule, a hint would reduce misses in AQ-01-style questions. | Optional, and only if Andrei picks option (c) above. Otherwise leave it as is. |
| 3 | minor | `apps/mcp/src/tools.ts:51` | A board item whose `phaseId` is not in `board.phases` makes the **whole** board call return `INTERNAL`. That is the right fail-closed choice, but nothing tests it. | Optional: add a unit test with a fake API board that has an orphan `phaseId` and expects `INTERNAL`. |

## Test quality
- The tests use an in-process `Client` over `InMemoryTransport` against the real API app on seeded PGlite (`test-api.test-helper.ts`, `../../api/src/test-support/seeded-app.js`, test-only). GC-11 deep-equals Ana's cookie-session `/board` response. The tester adds a stdio smoke test on the built `dist/` (`tester.test.ts`).
- No assertion was weakened. T-002's zero-tools check is replaced by an exact four-tool check (`read-tools.test-helper.ts`), which matches the contract change. `server.test.ts` still checks the server identity and adds a never-throws check. The stdio test is kept.
- The revoked-token test (`tools.test.ts:249`) revokes every token with raw SQL. That is acceptable in an isolated per-test PGlite harness.

## Scope
The diff touches `apps/mcp/**`, `apps/mcp/package.json` (the `zod` pin), `package-lock.json` (only the matching `zod` line in the `apps/mcp` block), `reports/T-009-*`, `tickets/T-009-mcp-server.md` and `docs/LEARNINGS.md` (allowed by the repo's CLAUDE.md). There are no changes to `packages/core`, `apps/api`, the SPEC or protected paths, and the verify step "protected paths untouched" passed.

## Checks
- [x] All 5 plan findings applied or documented
- [x] Tool names, inputs, outputs and descriptions match C-05. Inlined field names are recorded.
- [x] Error mapping: envelope → `isError` + `{code,message}`. Network failure or non-JSON → `INTERNAL`.
- [x] Token absent from results, errors and logs (stderr covered by `stdio.test.ts`/`tester.test.ts`)
- [x] Hidden == missing (D-016)
- [x] Tests exercise real behavior with no weakened or deleted coverage
- [x] Scope limited as briefed
- [x] `scripts/verify.sh` run: OK

## Cost
- see ledger
