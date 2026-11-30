# T-001 implementation report (round 1)

- Agent: implementer · Branch: t001-cost-capture · Date: 2026-11-30
- Status: done

## Plan
(Copied from the ticket's Plan section. Unchanged during the build.)
- Files to touch: `scripts/log-cost.sh`, `scripts/ticket-cost.sh` (new); `tests/scripts/log-cost.test.sh`, `tests/fixtures/run-result.json`, `tests/fixtures/run-result-missing-cost.json` (new); `ledger/README.md` (new). No change to the `ledger/costs.csv` header or `docs/WORKFLOW.md`.
- Approach: `log-cost.sh` checks for `jq` first and shows an install hint if it's missing. It then validates the flags, reads `total_cost_usd`, `duration_ms` and `modelUsage` (per-model aggregate tokens) with `jq`, and checks that every value is present and numeric. It builds the CSV row in memory and appends it only after all checks pass. `ticket-cost.sh` sums the `cost_usd` column for the ticket and reads the budget from the ticket file's `| Budget |` row. Both honour the `COSTS_CSV` / `TICKETS_DIR` env overrides, so the tests use temp copies and never touch the real ledger.
- Tests written first:
  - a run appends exactly one correct row and the header is unchanged;
  - a missing field gives a non-zero exit and a message, and nothing is appended;
  - a missing or bad flag gives a non-zero exit, and nothing is appended;
  - with no `jq` on PATH, the script exits non-zero with an install hint;
  - `ticket-cost.sh` prints the total and the budget for a fixture ticket.
- Plan review needed: no (low risk, calibration ticket).

## Done
- `scripts/log-cost.sh <result.json> --ticket --round --agent --phase [--release --interventions --result --notes]` appends one row to `ledger/costs.csv` from a `claude -p --output-format json` result. It refuses to append if any required JSON field is missing or non-numeric, the JSON is invalid, a flag is missing or bad, or the ledger header differs from the fixed header. If the ledger has no trailing newline, the script adds one before appending.
- `scripts/ticket-cost.sh T-NNN` prints, for example, `T-001: spent $1.75 of $5 budget (35%) · 2 runs · rounds 1`. It fails if the ticket file or its Budget row is missing.
- Tests: 23 assertions over fictional fixtures.
- Usage and column sources are documented in `ledger/README.md`.

## Files changed
- `scripts/log-cost.sh` (new)
- `scripts/ticket-cost.sh` (new)
- `tests/scripts/log-cost.test.sh` (new)
- `tests/fixtures/run-result.json`, `tests/fixtures/run-result-missing-cost.json` (new, fictional values)
- `ledger/README.md` (new)
- `tickets/T-001-cost-capture.md` (Plan section only)

## Interfaces created or changed
- CLI: `scripts/log-cost.sh <result.json> --ticket T-NNN --round 1-3 --agent <role> --phase <phase> [--release v1] [--interventions N] [--result text] [--notes text]`. Exit codes: 0 = appended, 1 = validation error (nothing appended), 2 = usage error or `jq` missing.
- CLI: `scripts/ticket-cost.sh T-NNN`. Exit codes: 0 = printed, 1 = error, 2 = usage error.
- Env: `COSTS_CSV` (ledger path) and `TICKETS_DIR` (tickets dir) overrides.

## Deviations from spec
None from `docs/SPEC.md`. These are interpretation choices the ticket left open, documented in `ledger/README.md`:
- `input_tokens` includes cache reads and cache writes, summed across all models in `modelUsage`. Fresh input alone would heavily undercount cached runs (in the fixture, 4,200 fresh vs 184,200 total).
- `model` lists every model used, highest cost first, joined with `+` (sub-agents or background calls may use a second model).
- `wall_clock_min` is `duration_ms / 60000`, rounded to 0.1. (`run-agent.sh` rounds its printed minutes up to whole minutes.)
- `human_interventions`, `result` and `notes` come from optional flags and default to empty. `release` defaults to `v1`.

## Self-verification
| Check | Command | Result (pasted output summary) |
|---|---|---|
| verify.sh | `scripts/verify.sh` (run as `bash scripts/verify.sh`) | `verify: OK (structure only; product checks added at G2)` |
| Ticket checks | `bash tests/scripts/log-cost.test.sh` | `log-cost tests: 23 passed, 0 failed` |
| Smoke | `bash scripts/ticket-cost.sh T-001` (real, empty ledger) | `T-001: spent $0.00 of $5 budget (0%) · 0 runs · rounds -` |

## Open issues
- The executable bit isn't set on `scripts/log-cost.sh`, `scripts/ticket-cost.sh` or `tests/scripts/log-cost.test.sh`, because `chmod` isn't available headless. The tests call them with `bash ...`. A human should run `chmod +x` on them, or `git update-index --chmod=+x`, before merge so `scripts/log-cost.sh ...` works as written in the ticket.
- `ticket-cost.sh` reads columns 1–11 with a plain comma split. This is safe because `log-cost.sh` quotes only `result` and `notes` (columns 13–14). Hand-edited rows that quote earlier columns would break it.
- The date is the local date when `log-cost.sh` runs, not the run's start date. Log right after the run.

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)
- None. All tests passed on the first run. No LEARNINGS entry was added.

## Cost
- see ledger
