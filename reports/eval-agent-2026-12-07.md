
## Run 2026-12-07T16:35:13.371Z

- Model under test: `claude-sonnet-5-5` · Judge: `claude-opus-5-5` · Runs per case: 1 (fewer than 5: smoke only, not release evidence)
- Overall: **FAIL** (SPEC §7: 5/5 tool + fact, ≥ 4/5 judge)
- Tokens in/out: 20581 / 690 · Cost: $0.0807 · Wall clock: 20.0 s

| Case | Tool | Fact | Judge | Verdict |
|---|---|---|---|---|
| AQ-01 | 1/1 | 1/1 | 0/1 (need 1) | FAIL |

### AQ-01: "What did Kenji finish in Phase 1?"

| Run | Tool | Fact | Judge (reason) | Tokens in/out | Cost | Latency |
|---|---|---|---|---|---|---|
| 1 | pass: called: list_projects, get_lane, get_project_board, get_project_board | pass: all facts present | FAIL: judge unusable: MCP server company-graph: absent | 15152 / 529 | $0.0807 | 8.3 s |

<details><summary>Run 1 answer</summary>

```text
The project has no phase named "Phase 1". Its first phase, by ordinal, is "Data foundation", so I took that to be what you meant.

Kenji Sato has finished two items in Data foundation:
- **Ingest shipment feed**, done 2 Dec.
- **Build data quality checks**, done 5 Dec.

Kenji is still working on "Backfill 2025 shipments", which is also in Data foundation. His lane is fresh, last updated 7 Dec.
```
</details>
