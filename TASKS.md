# TASKS: the board

*Written by the coordinator only. This is the coordinator's memory: if its session restarts, it rereads this file and carries on.*
*Detail lives in `tickets/T-xxx.md`. This board is the index.*

Current phase: **A0: System setup → then B: execution (W1 = T-001)** · Release: v1 · Demo: 2026-12-14 · Release budget: $130 · Spent: $0

## Now
- [A0] System setup — Andrei + Claude — remaining: coordinator, implementer, tester, reviewer, security-reviewer agents; brief template + loop; golden/TASKS hook. Blocks T-001

## Next
- [T-001] Cost capture (calibration) — implementer — branch: t001-cost-capture — depends on: — — budget: $5 · spent: $0 — round 0/3
- [T-002] Monorepo scaffold, verify.sh, CI — implementer — branch: t002-monorepo-scaffold — depends on: T-001 — budget: $10 · spent: $0
- [T-003] Ontology schema — implementer — branch: t003-ontology-schema — depends on: T-002 — budget: $10 · spent: $0
- [T-004] Actions, policy, events — implementer — branch: t004-actions-policy-events — depends on: T-003 — budget: $10 · spent: $0
- [T-005] Auth — implementer — branch: t005-auth — depends on: T-003 — budget: $10 · spent: $0
- [T-006] Seed + demo reset — implementer — branch: t006-seed-demo-reset — depends on: T-004, T-005 — budget: $5 · spent: $0
- [T-007] Read queries — implementer — branch: t007-read-queries — depends on: T-004 — budget: $5 · spent: $0
- [T-008] API routes — implementer — branch: t008-api-routes — depends on: T-005, T-006, T-007 — budget: $5 · spent: $0
- [T-009] MCP server — implementer — branch: t009-mcp-server — depends on: T-008 — budget: $10 · spent: $0
- [T-010] Web sign-in + shell — implementer — branch: t010-web-signin-shell — depends on: T-008 — budget: $5 · spent: $0
- [T-011] Web board — implementer — branch: t011-web-board — depends on: T-010 — budget: $5 · spent: $0
- [T-012] Web editing — implementer — branch: t012-web-editing — depends on: T-011 — budget: $5 · spent: $0
- [T-013] Golden runner — implementer — branch: t013-golden-runner — depends on: T-006, T-009, T-012 — budget: $5 · spent: $0
- [T-014] Agent eval runner — implementer — branch: t014-agent-eval-runner — depends on: T-006, T-009 — budget: $5 · spent: $0
- [T-015] Deploy Vercel + Neon — implementer + Andrei — branch: t015-deploy-vercel-neon — depends on: T-012 — budget: $5 · spent: $0
- [T-016] Slack baseline — implementer — branch: t016-slack-baseline — depends on: — — budget: $3 · spent: $0
- [A3b] Copy approved golden cases GC-01..GC-14 into `evals/golden/` — Andrei only

## Blocked
-

## Ready to merge
-

## Done
- [A4] Tickets — Andrei + Claude (ticket writer) — `tickets/` T-001..T-016 — G4 approved 2026-11-30 (D-017 to D-019)
- [A3] Spec + golden cases — Andrei + Claude (spec writer) — `docs/SPEC.md` v1 — G3 approved 2026-11-30 (D-012 to D-016)
- [A1] Business understanding — Andrei + Claude (business analyst) — `docs/BUSINESS.md` — G1 approved 2026-11-29
- [A2] Architecture — Andrei + Claude (architect) — `docs/ARCHITECTURE.md` v2 — G2 approved 2026-11-29 (D-005 to D-011)
- [A0a] Repo skeleton and workflow — Andrei + Claude — 2026-11-29

<!--
Entry format for execution tickets:
- [T-012] <title> — <agent> — branch: t012-<slug> — depends on: T-011 — budget: $3 · spent: $1.20 — round 1/3
-->
