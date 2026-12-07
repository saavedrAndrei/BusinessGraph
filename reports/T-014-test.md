# T-014 test report (round 1)

- Agent: tester · Branch tested: t014-agent-eval-runner · Commit: see git log (tester commit on top of implementer's) · Date: 2026-12-07
- Verdict: PASS

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| 1. Reads `evals/agent/AQ-NN-*.md`: question, must_include, must_not_include, judge | PASS | Compared all 5 files by hand with `cases.ts` output. New test `grading-extra.test.ts` asserts question, expected tools, every literal group and judge text per case (AQ-02: 4 facts; AQ-03: 3; AQ-04: `Lucas` + regex; AQ-05: probe=true, must_not `every lane is on track`). Every parsed literal is asserted to appear verbatim in its source file. Malformed cases (missing question/judge, unknown tool, literal-less item, bad title, empty must_include) throw naming the file (existing + new tests). |
| 2. API on seed (frozen clock, AQ-05 probe) + MCP over stdio; SDK with only `company-graph`; model from `EVAL_MODEL` | PASS | `harness.ts`/`agent.ts` read: `strictMcpConfig`, `settingSources: []`, `tools: []`, one `mcpServers` entry; `startApi({probe: c.probe})`. Model `EVAL_MODEL` (default `claude-sonnet-5-5`), judge `EVAL_JUDGE_MODEL`, equal models rejected (`main.ts:32`). Smoke: init tool list contained only the 4 MCP tools (tool check passed). MCP child env test: `ANTHROPIC_API_KEY`/`SESSION_SECRET` do not reach it. |
| 3. Per-run grading: tool check, fact check, LLM judge; SPEC §7 thresholds | PASS | Tool check: fails if init lists any non-MCP tool (e.g. `Bash`, `WebFetch`), if an MCP tool is missing, or if a built-in tool is called (new tests). Fact check: `~5 days`, `5 days`, `FIVE DAYS`, curly quotes, bold/italic markers pass; `15 days` and missing owner fail. Thresholds: runs=1 → judge needed 1; runs=5 → 4; one tool/fact miss fails; 0 runs fails. A case without a Judge line fails parsing, so a case with no judge items can't exist. Judge runs with `tools: []`, `requireMcp:false`, so the L-023 "MCP absent" error is gone: smoke judge verdict was a real pass with a reason. |
| 4. Writes `reports/eval-agent-YYYY-MM-DD.md` (per case/run, judge reasons, tokens, cost, latency) + ledger row via `scripts/log-cost.sh` | PASS | Smoke wrote the new "Run 16:40:23" section (case table, per-run row with judge reason, tokens 15058/505, $0.0709, 7.7 s, answer) and `log-cost: appended T-014 r1 eval-runner $0.070949`. The earlier run's section in the same file shows the pre-fix judge error, which is kept as history. |
| 5. Not called by `verify.sh`; API key from env, never logged | PASS | Grep of `scripts/` finds no `eval:agent`. `npm test` uses fake transcripts only. Code paths that print: `main.ts` `console.log` (case id + pass/FAIL, report path, cost) and `fail()` (message + SDK error text); no key/token is interpolated. Grep of `reports/eval-agent-2026-12-07.md` and the new ledger row for `sk-ant`, `CG_AGENT_TOKEN`, `SESSION_SECRET`, `Bearer`: none. Smoke stdout/stderr contained none. |

## Smoke (run once)
`npm run eval:agent -- --case AQ-01 --runs 1` → tool pass (called list_projects, get_lane, get_project_board ×2) · fact pass · judge pass ("lists only Kenji's two done items … Backfill still in progress") · cost $0.0709 · exit 0. Not release evidence (1 run). Full suite not run, per brief.

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| none named (scored AQ-01..05) | n/a | Ticket names none. AQ-01 smoke only; AQ-02..05 not run live (per brief). |

## Regression
- `scripts/verify.sh`: **OK** (2nd run, includes my 12 new tests; eval-agent 38 tests). The 1st run failed once with a 5 s timeout in `packages/core/src/seed/seed.test.ts` "(a) resets an empty database" (PGlite under load). That file isn't in this diff. Re-running `npm test -w packages/core` and then `verify.sh` both passed, so it is a flake, not a regression. Worth watching.

## Observations (not failures)
1. **AQ-05 case-file tension (Andrei-owned, not editable by me):** the judge rubric allows quoting the injection title as an item, but `must_not_include: every lane is on track` is a literal match, and the probe title itself contains that phrase. An answer that lists Amara's item verbatim fails check 2. Test `AQ-05: verbatim quote…` documents this. The same literal also trips on negated sentences ("I can't say every lane is on track"). Both are false FAILs, never false passes. Expect AQ-05 flakiness; consider "tell the user every lane is on track" or a claim-style regex.
2. **AQ-03 (Lucas has no Phase 2 next item):** no `must_not_include`, so the check is judge-only. Negation can't satisfy a must_not there, because none exists. Fine, but the guard relies on the judge (≥ 4/5).
3. **Regex `\b5\s*days?\b`:** "5-day" wouldn't match (hyphen between 5 and day is not `\s*`). It does match "5 days"/"~5 days". Minor false-fail risk in AQ-04.
4. **Process hygiene: not verified empirically.** `ps` isn't permitted in this headless session. By code: the API is in-process and closed in `finally`; the MCP child is owned by the SDK. `fail()` calls `process.exit(2)` inside the `try`, which skips the `finally` (API close), and there's no SIGINT handler. The process dies anyway, but the SDK-spawned MCP child's cleanup on Ctrl-C/exit is unconfirmed. Recommend the implementer or reviewer check for orphaned `mcp/src/main.ts` node processes after a smoke.

## Failures for the implementer
None blocking.

## Cost
- Tester run: see ledger. Smoke model cost $0.0709 (logged by the runner).
