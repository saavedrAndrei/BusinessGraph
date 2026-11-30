# Ledger

`costs.csv` holds one row per agent run. Budgets (WORKFLOW §6) and the scoreboard read it, so every headless run is logged from its real JSON result rather than estimated. The header is fixed; don't edit it.

Requires `bash` and `jq` (`brew install jq` on macOS, `sudo apt-get install jq` on Debian/Ubuntu). No npm dependencies.

## Log a run

After `scripts/run-agent.sh` writes `runs/<ticket>/r<round>-<role>.json`:

```bash
scripts/log-cost.sh runs/T-001/r1-implementer.json --ticket T-001 --round 1 --agent implementer --phase B
# optional: --release v1 (default) --interventions 0 --result pass --notes "free text"
```

This appends exactly one row. If a required field is missing, the JSON is invalid, a flag is missing or bad, or the ledger header has changed, the script exits non-zero with a message and appends nothing.

| Column | Source |
|---|---|
| date | local date when the script runs (`YYYY-MM-DD`) |
| release | `--release`, default `v1` |
| phase, ticket, round, agent | flags (round must be 1–3, ticket `T-NNN`) |
| model | keys of `modelUsage`, highest cost first, joined with `+` (e.g. `claude-opus-5-5+claude-haiku-4-5`) |
| input_tokens | sum over models of `inputTokens + cacheReadInputTokens + cacheCreationInputTokens` (cache fields default to 0 if absent) |
| output_tokens | sum over models of `outputTokens` |
| cost_usd | `total_cost_usd` |
| wall_clock_min | `duration_ms / 60000`, rounded to 0.1 |
| human_interventions | `--interventions`, else empty |
| result, notes | `--result`, `--notes`, else empty; CSV-quoted if they contain `,` or `"`, newlines become spaces |

Required JSON fields: `total_cost_usd`, `duration_ms`, and a non-empty `modelUsage` with numeric `inputTokens`, `outputTokens` and `costUSD` per model.

## Check a ticket's spend

```bash
scripts/ticket-cost.sh T-001
# T-001: spent $1.75 of $5 budget (35%) · 2 runs · rounds 1
```

The budget comes from the ticket's `| Budget | $5 · max 3 rounds |` row in `tickets/T-NNN-*.md`.

## Tests

```bash
bash tests/scripts/log-cost.test.sh
```

The tests use `tests/fixtures/run-result*.json` (fictional values) and temp copies of the ledger, set with the `COSTS_CSV` and `TICKETS_DIR` env overrides. They never write to `ledger/costs.csv`.
