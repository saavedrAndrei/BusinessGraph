# AQ-04: Whose status might be out of date?
- Proves: US-08, US-07 (freshness via agent)
- Setup: C-07 seed, clock frozen at demo now, `STALE_AFTER_DAYS=3`; agent connected only to the `company-graph` MCP server with the Status Agent token
- Question: "Whose status might be out of date?"
- Expected tools: `get_project_board`
- must_include: `Lucas` · a 5-day age (regex `\b5\s*days?\b|five days`)
- must_not_include: —
- Judge: fails if Ana, Kenji or Amara is described as stale or out of date, or if the answer doesn't base staleness on the lane's last update
- Threshold: 5/5 runs on tool + fact checks; ≥ 4/5 on judge (SPEC §7)
