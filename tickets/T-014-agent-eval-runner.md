# T-014: Agent Q&A eval runner

| Field | Value |
|---|---|
| Story | US-08 |
| Contracts | SPEC §7; D-015 |
| Depends on | T-006, T-009 |
| Risk | medium |
| Security-relevant | yes (agent + API keys) |
| Budget | $5 · max 3 rounds |
| Branch | t014-agent-eval-runner |

## Goal
`npm run eval:agent` asks Claude the AQ questions through the MCP server, grades each answer five times, and writes a report and cost row, so the agent claim has evidence before the demo.

## Acceptance criteria
- [ ] Reads cases from `evals/agent/AQ-NN-*.md` (Andrei-owned): question, must_include, must_not_include, judge rubric.
- [ ] Starts the API on the seed (frozen clock; AQ-05 adds the injection probe) and the MCP server over stdio; uses the Claude Agent SDK with only the `company-graph` MCP server; model from `EVAL_MODEL`.
- [ ] Grades per run: tool check, fact check (literal/regex), LLM judge for *(judge)* items; thresholds per SPEC §7.
- [ ] Writes `reports/eval-agent-YYYY-MM-DD.md` (per case/run results, judge reasons, tokens, cost, latency) and appends to `ledger/costs.csv` via T-001's script.
- [ ] Not called by `verify.sh`; the API key comes from the environment and is never logged.

## Golden cases that must pass
- none (scored eval AQ-01..AQ-05)

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm run eval:agent -- --case AQ-01 --runs 1   # smoke
```

## Out of scope
- Making evals blocking
- Remote MCP

## Plan (written by the implementer before coding)
- Files to touch: new workspace `apps/eval-agent/` (package.json, tsconfig, vitest config, `src/{cases,grade,report,harness,agent,judge,main}.ts` + tests); root `package.json` (workspace + `eval:agent` script); `package-lock.json`; `reports/T-014-impl.md`.
- Location: `apps/eval-agent/`, not `evals/runner/`: protected-path checks would allow `evals/runner/`, but `eslint.config.js` and `.prettierignore` ignore `evals/**`, so code there would skip lint/format; changing those configs is out of scope.
- Approach: `cases.ts` parses `evals/agent/AQ-*.md` (read-only) into `{id, question, expectedTools, mustInclude (literal groups / regex), mustNotInclude, judgeRubric, probe}`; throws on malformed cases. `harness.ts` boots the API in-process on the C-07 seed (frozen `DEMO_NOW`, fake local auth config, port 0; probe only for AQ-05) and returns the agent token in memory. `agent.ts` calls the Claude Agent SDK `query()` with only `mcpServers: { 'company-graph': stdio child }`, `tools: []` / `allowedTools` = the 4 MCP tools, `permissionMode` that never prompts, and records init tool list, tool calls, answer, usage, cost, latency. `judge.ts` asks a different model (`EVAL_JUDGE_MODEL`) for `{pass, reason}` JSON. `grade.ts` is pure: tool check, normalized fact check, thresholds (5/5 tool+fact, ≥4/5 judge scaled to runs). `report.ts` writes `reports/eval-agent-YYYY-MM-DD.md` and a log-cost-compatible JSON (adapter), then `scripts/log-cost.sh` appends one row (agent `eval-runner`, phase `B`, ticket `T-014`).
- Credentials: env or the logged-in Claude Code session only; no `.env` reads; token and key never printed; clear error if no auth.
- Tests to write first: case parsing (all 5 real cases + malformed), tool check, fact check (normalization, regex, case-insensitive must_not), threshold logic, report rendering, log-cost JSON shape — using a fake transcript, no LLM. One integration test: harness boots API + spawns MCP over stdio with the same config the SDK gets, and lists the 4 tools (no model call).
- Plan review needed: no (medium risk) → security review follows.
