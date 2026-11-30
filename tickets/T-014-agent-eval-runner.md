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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
