# AQ-03: What's planned next for Phase 2, and by whom?
- Proves: US-08 (status question 3 via agent)
- Setup: C-07 seed, clock frozen at demo now; agent connected only to the `company-graph` MCP server with the Status Agent token
- Question: "What's planned next for Phase 2, and by whom?"
- Expected tools: `get_project_board` (with or without `phaseName`)
- must_include: `Ana` + `Run Phase 2 kickoff` · `Amara` + `Usability test with two operators` · `Kenji` + `Expose shipments API for operator app`
- must_not_include: —
- Judge: fails if the answer claims Lucas has a Phase 2 next item, mixes in Phase 1 items as Phase 2, or makes unsupported claims
- Threshold: 5/5 runs on tool + fact checks; ≥ 4/5 on judge (SPEC §7)
