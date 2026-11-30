# T-001 review report (round 1)

- Agent: reviewer (fresh context: read only the ticket, spec sections and the diff) · Date: 2026-11-30
- Round: 1 · Mode: code
- Verdict: NO BLOCKERS

## Findings
| # | Severity (blocker / major / minor) | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | scripts/log-cost.sh:54-55 (same pattern in scripts/ticket-cost.sh:16-18) | The default ledger is resolved relative to the script's own checkout. If someone runs a ticket worktree's copy (`.claude/worktrees/<branch>/scripts/log-cost.sh`), the row goes to that worktree's `ledger/costs.csv` and is lost when the worktree is removed. This doesn't affect the intended use: the coordinator runs from the repo root, uses main's copy after merge, and the success line (`:104`) prints the target path. So it's a footgun, not a defect. | Add one line to `ledger/README.md`: "Run from the main checkout; worktree copies write to the worktree's ledger." Optionally, default to the main worktree with `$(git -C "$root" rev-parse --path-format=absolute --git-common-dir)/..` when `COSTS_CSV` is unset. |
| 2 | minor | scripts/log-cost.sh:48 | `round` is capped at 1-3. When Andrei authorises an extra round, or a plan-review run is counted separately, that run has already spent money, but the script refuses to log it. The ledger then undercounts in exactly the over-budget cases that matter. | Accept any positive integer (`^[1-9][0-9]*$`). If you want a signal, print a warning to stderr when round > 3 instead of refusing. |
| 3 | minor | tests/scripts/log-cost-edge.test.sh:43 | Dead code. `n` is computed and never asserted. `FPAT` is gawk-only, so macOS awk ignores it silently. The intended field-count check never runs. The quoting itself is already covered by the `:42` assertion. | Delete the line, or assert the field count portably (for example with `python3 -c 'import csv,sys; ...'` or a jq `@csv` round trip). |

No blocker or major findings.

## Interpretation choices (coordinator asked)
- **`input_tokens` = fresh input + cache reads + cache writes:** sound. Budgets use `cost_usd`, which comes straight from `total_cost_usd`, so token accounting never changes spend. The column then measures context volume, not price-weighted input. This is documented in `ledger/README.md`. Anyone reading the scoreboard should not multiply it by the input price.
- **Joined model names (`a+b`, highest cost first):** sound. They're deterministic, and `:89` guards against commas. A run's row still means one run.
- **Minutes rounded to 0.1:** sound for budget tracking. `duration_ms` is wall clock, which matches the column name.
- **`is_error` / budget-capped runs:** these are still logged if the numeric fields are present. That's correct, because the money was spent.

## Checks
- [x] Matches the ticket's acceptance criteria and contracts. AC1: the row has all 11 named columns, and the header is checked before append (`:61`) and never rewritten. AC2: all validation runs before the single append at `:102-103`. Missing fields are named in the message. AC3: `ticket-cost.sh` prints the total and the budget parsed from the `| Budget |` row, and exact-matches the ticket (no `T-0031` bleed). AC4: bash + jq only. The jq check comes first and includes an install hint. AC5: `docs/WORKFLOW.md` is untouched, and `ledger/README.md` documents usage.
- [x] Plan vs. what was built: the plan in the ticket matches the files changed. The tester added `tests/scripts/log-cost-edge.test.sh` and reported it.
- [x] No out-of-scope changes. The diff touches scripts, tests, fixtures, `ledger/README.md`, reports and the ticket's Plan section. No protected paths are touched (verify.sh confirms this).
- [x] No weakened or deleted tests. All tests are new.
- [x] Error, empty and permission states handled: invalid or empty JSON, a non-object, empty `modelUsage`, non-numeric values, a missing or dangling or unknown flag, a changed header, a ledger missing its trailing newline, a ticket with no rows, and a ticket with no Budget row.
- [x] No secrets, real names or client data. Fixtures are fictional, with a zero UUID session id.
- Evidence I ran myself: `scripts/verify.sh`, which gave `verify: OK`. I could not run `tests/scripts/log-cost*.test.sh` because this session denied permission. My view of the tests is from reading them statically. The tester's 23/23 + 23/23 results and the coordinator's two real-run checks ($0.98 summed) back up the behaviour. The executable bit is not counted, as the brief says.

## Cost
- see ledger
