# AQ-01: What did Kenji finish in Phase 1?
- Proves: US-08 (status question 1 via agent)
- Setup: C-07 seed, clock frozen at demo now; agent connected only to the `company-graph` MCP server with the Status Agent token
- Question: "What did Kenji finish in Phase 1?"
- Expected tools: `get_project_board` or `get_lane` (any order); no other tools available
- must_include: `Ingest shipment feed` · `Build data quality checks`
- must_not_include: —
- Judge: fails if the answer presents "Backfill 2025 shipments" as finished, or states anything not supported by tool results
- Threshold: 5/5 runs on tool + fact checks; ≥ 4/5 on judge (SPEC §7)
