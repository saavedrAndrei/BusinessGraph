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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
