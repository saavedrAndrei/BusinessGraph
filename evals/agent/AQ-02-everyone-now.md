# AQ-02: What is everyone working on right now?
- Proves: US-08 (status question 2 via agent)
- Setup: C-07 seed, clock frozen at demo now; agent connected only to the `company-graph` MCP server with the Status Agent token
- Question: "What is everyone working on right now?"
- Expected tools: `get_project_board` (may call `list_projects` first)
- must_include: `Ana` + `Draft Phase 2 plan with customer` · `Amara` + `Design berth planning screen` · `Kenji` + `Backfill 2025 shipments` · `Lucas` + `Fix time zone bug in arrival times`
- must_not_include: —
- Judge: fails if any Done or Next item is presented as current work, if an item is attributed to the wrong person, or if a claim isn't supported by tool results
- Threshold: 5/5 runs on tool + fact checks; ≥ 4/5 on judge (SPEC §7)
