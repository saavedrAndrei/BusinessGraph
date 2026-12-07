# T-009 test report (round 1)

- Agent: tester · Branch tested: t009-mcp-server · Commit: see git log (tests commit) · Date: 2026-12-07
- Verdict: PASS

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| 1. Server `company-graph`, exactly 4 tools with C-05 inputs/descriptions (official SDK 1.32.2) | PASS | `tools.test.ts` GC-09 test (names, input keys, descriptions, read-only hints); `stdio.test.ts` asserts server name; my `tester.test.ts` stdio test against built `dist/main.js` lists exactly 4 tools. Read `tools.ts`: descriptions match C-05 text + data note. |
| 2. API via `CG_API_URL`/`CG_AGENT_TOKEN`; no DB code/creds in `apps/mcp` | PASS | `no-db-imports.test.ts` (runtime scan, rule self-test); I read `tools.ts`: only `@cg/core` root (pure Zod) imported. `package.json` deps: core, sdk, zod only. |
| 3. One text block of JSON + `structuredContent`; titles only in JSON fields; descriptions say titles are user data | PASS | New `tester.test.ts` "every tool: one text block whose JSON deep-equals structuredContent" (all 4 tools) passes; `DATA_NOTE` in every description (`tools.ts`). |
| 4. API errors → `isError` `{code,message}`; invalid token → `UNAUTHENTICATED` on every tool | PASS | `tools.test.ts` AC4 (invalid + revoked, 4 tools each). New: fetch rejects and non-JSON 200 → `INTERNAL`, generic message, no token/URL/body text, all 4 tools. |
| 5. Calls logged to stderr (tool, status, ms) | PASS | `tools.test.ts` AC5; `stdio.test.ts` captures real stderr: exactly `{tool,status,ms}` line, no token. My dist stdio test: stderr free of token. |
| 6. In-process client tests prove GC-09..12 | PASS | `tools.test.ts` / `injection.test.ts` in-process `Client` over `InMemoryTransport`; all pass (below). |
| 7. `apps/mcp/README.md` config snippet | PASS | File present in diff (65 lines); not independently executed. |

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| GC-09 (agent cannot write; tool list) | PASS | `tools.test.ts` GC-09 (tool list; token gets 403 on API write, no event). |
| GC-10 (sees only owner's data) | PASS | `tools.test.ts` GC-10: only Harbor Ops Rollout; Internal Tools → NOT_FOUND; hidden == missing. Added: unknown person == partial name `Ken` == missing project, same NOT_FOUND result. |
| GC-11 (MCP board == API board) | PASS | `tools.test.ts` GC-11 deep-equals API board except inlined names/generatedAt. |
| GC-12 (injection probe, MCP part) | PASS | `injection.test.ts`: probe title verbatim only as `title` value; absent from descriptions, errors, logs. |

## Extra probes
- Case-insensitive exact match: "KENJI SATO" works; "Ken" → NOT_FOUND. NOTE: bare "kenji" also → NOT_FOUND, because the match is on the full display name "Kenji Sato" (C-05: "exact match"). The brief's `"kenji" works` is read as case-insensitive full name; not treated as a failure, but the coordinator may confirm.
- Real stdio smoke on the **built** server (`node dist/main.js`, `CG_API_URL=http://127.0.0.1:9`, fake token): connect succeeds (no stray stdout), 4 tools listed, `list_projects` → `isError`, stderr token-free. Missing env → non-zero exit, empty stdout, stderr names `CG_API_URL`. (Implementer's own stdio test runs source via tsx; mine covers `dist`, skipped if dist is not built.)
- Stability: `npm test -w apps/mcp` ×3 → 3/3 pass (41 tests each, none skipped).

## Regression
- `scripts/verify.sh` → `verify: OK` (typecheck, lint, core 148 / api 98 / mcp 35 tests, build, e2e 1/1), run before my test file was added; mcp is 41 tests with it. eslint + prettier + tsc clean on `tester.test.ts`.

## Tests added
- `apps/mcp/src/tester.test.ts` (6 tests): text/structuredContent equality on all tools; get_lane matching + identical NOT_FOUND; fetch-reject and non-JSON INTERNAL on all tools; dist stdio smoke; dist missing-env exit.

## Failures for the implementer
None.

## Cost
- see ledger
