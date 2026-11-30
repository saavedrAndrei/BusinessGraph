# T-001: Cost capture from headless runs (calibration ticket)

| Field | Value |
|---|---|
| Story | — (agent system; WORKFLOW §6 budget, ROADMAP §4) |
| Contracts | — (`ledger/costs.csv` header) |
| Depends on | none |
| Risk | low |
| Security-relevant | no |
| Budget | $5 · max 3 rounds |
| Branch | t001-cost-capture |

## Goal
Every agent run started headless appends one accurate cost row to `ledger/costs.csv`, so budgets and the scoreboard use real numbers. This is also the first ticket through the loop: it calibrates briefs, reports and gate checks on low-risk work.

## Acceptance criteria
- [ ] Given a JSON result file from `claude -p --output-format json`, when `scripts/log-cost.sh <result.json> --ticket T-001 --round 1 --agent implementer --phase B` runs, then exactly one row is appended to `ledger/costs.csv` with date, release `v1`, phase, ticket, round, agent, model, input_tokens, output_tokens, cost_usd, wall_clock_min, and the header is unchanged.
- [ ] Missing fields in the JSON produce a non-zero exit and a clear message; nothing is appended.
- [ ] `scripts/ticket-cost.sh T-001` prints the ticket's total spend and its budget from the ticket file.
- [ ] Uses only bash + `jq` (no npm dependency); `jq` absence is reported with an install hint.
- [ ] `docs/WORKFLOW.md` is not edited; usage is documented in `ledger/README.md`.

## Golden cases that must pass
- none

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
bash tests/scripts/log-cost.test.sh   # uses a fixture JSON in tests/fixtures/
```

## Out of scope
- Running agents headless (coordinator mechanics)
- Dashboards or charts

## Plan (written by the implementer before coding)
- Files to touch: `scripts/log-cost.sh`, `scripts/ticket-cost.sh` (new); `tests/scripts/log-cost.test.sh`, `tests/fixtures/run-result.json`, `tests/fixtures/run-result-missing-cost.json` (new); `ledger/README.md` (new). No change to `ledger/costs.csv` header or `docs/WORKFLOW.md`.
- Approach: `log-cost.sh` checks for `jq` first (install hint), validates flags, reads `total_cost_usd`, `duration_ms` and `modelUsage` (per-model aggregate tokens) with `jq`, validates every value is present and numeric, builds one CSV row in memory, and appends it only after all checks pass. `ticket-cost.sh` sums column `cost_usd` for the ticket and reads the budget from the ticket file's `| Budget |` row. Both honour `COSTS_CSV` / `TICKETS_DIR` env overrides so tests use temp copies, never the real ledger.
- Tests to write first: append exactly one correct row + header unchanged; missing field → non-zero, message, nothing appended; missing required flag → non-zero, nothing appended; no `jq` on PATH → non-zero with install hint; `ticket-cost.sh` total + budget from a fixture ticket.
- Plan review needed: no (low risk, calibration ticket) → reviewed by: n/a
