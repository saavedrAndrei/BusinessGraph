# T-001 test report (round 1)

- Agent: tester · Branch tested: t001-cost-capture · Commit: f3f92b1 (implementer) · Date: 2026-11-30
- Verdict: PASS

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| One row appended with date, v1, phase, ticket, round, agent, model, tokens, cost, minutes; header unchanged | PASS | `bash tests/scripts/log-cost.test.sh` 23/23 (row equals expected `…,claude-opus-5-5+claude-haiku-4-5,184200,10300,0.8421,12.6,,,`; 2 lines; header equal). My edge suite: no-trailing-newline ledger gets row on its own line, header intact; minimal modelUsage (no cache fields) correct; notes with comma/quote/newline stay one quoted CSV line. |
| Missing fields → non-zero, clear message, nothing appended | PASS | Edge suite: missing `total_cost_usd`, string cost, missing `inputTokens`, empty `modelUsage` (message names `modelUsage`), JSON array, empty file all exit non-zero, nothing appended. Each missing flag (`--ticket/--round/--agent/--phase`), dangling flag, unknown flag, no args, changed ledger header: rejected, nothing appended. |
| `ticket-cost.sh T-001` prints total spend and budget | PASS | Real ledger: `T-001: spent $0.00 of $5 budget (0%) · 0 runs · rounds -`. Temp ledger: multi-round ticket sums to `$0.60` of `$2.50` (3 runs), `T-0031` rows not counted; unknown ticket and ticket with no Budget row exit non-zero; row written by log-cost is read back by ticket-cost. |
| Bash + `jq` only; `jq` absence reported with install hint | PASS | No npm files. Test with empty PATH: exit 2, message includes "jq" and "install" (`brew install jq` / apt hint), nothing appended. |
| `docs/WORKFLOW.md` not edited; usage in `ledger/README.md` | PASS | `git diff main --stat -- docs` is empty; `ledger/README.md` documents usage, columns and required fields. |

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| none named | n/a | Ticket lists none |

## Regression
- `bash scripts/verify.sh` → OK (structure checks only; protected paths untouched).
- `bash tests/scripts/log-cost.test.sh` → 23 passed, 0 failed.
- New `bash tests/scripts/log-cost-edge.test.sh` (my addition) → 23 passed, 0 failed.
- Real `ledger/costs.csv` unchanged (header only); `git status` shows only my new test file before the commit.

## Notes (not failures)
- `scripts/log-cost.sh` and `scripts/ticket-cost.sh` are mode `-rw-r--r--` (no executable bit); the ticket's documented `scripts/log-cost.sh …` form needs `chmod +x` or `bash` prefix. Known headless limit; Andrei decides before merge.
- Fixture shape: `tests/fixtures/run-result.json` has top-level `total_cost_usd`, `duration_ms`, `usage`, `modelUsage` keyed by model id with `inputTokens/outputTokens/cacheReadInputTokens/cacheCreationInputTokens/costUSD`. This matches my knowledge of `claude -p --output-format json`; I did not capture a live run to compare, so that is unverified against a real file (there is no `runs/` output in the worktree).
- `input_tokens` includes cache read and cache creation tokens (documented in `ledger/README.md`). That is a design choice; flagging it so the scoreboard reader knows.

## Failures for the implementer
None.

## Cost
see ledger
