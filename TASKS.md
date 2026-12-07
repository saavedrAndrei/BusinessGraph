# TASKS: the board

*Written by the coordinator only. This is the coordinator's memory: if its session restarts, it rereads this file and carries on.*
*Detail lives in `tickets/T-xxx.md`. This board is the index.*

Current phase: **B: execution, T-017 (test-infra fix) ready to merge, then W6 (T-008)** · Release: v1 · Demo: 2026-12-14 · Release budget: $130 · Spent: $38.58

## Now
-

## Next
- [T-008] API routes — implementer — branch: t008-api-routes — depends on: T-005, T-006, T-007 — budget: $5 · spent: $0
- [T-009] MCP server — implementer — branch: t009-mcp-server — depends on: T-008 — budget: $10 · spent: $0
- [T-010] Web sign-in + shell — implementer — branch: t010-web-signin-shell — depends on: T-008 — budget: $5 · spent: $0
- [T-011] Web board — implementer — branch: t011-web-board — depends on: T-010 — budget: $5 · spent: $0
- [T-012] Web editing — implementer — branch: t012-web-editing — depends on: T-011 — budget: $5 · spent: $0
- [T-013] Golden runner — implementer — branch: t013-golden-runner — depends on: T-006, T-009, T-012 — budget: $5 · spent: $0
- [T-014] Agent eval runner — implementer — branch: t014-agent-eval-runner — depends on: T-006, T-009 — budget: $5 · spent: $0
- [T-015] Deploy Vercel + Neon — implementer + Andrei — branch: t015-deploy-vercel-neon — depends on: T-012 — budget: $5 · spent: $0
- [T-016] Slack baseline — implementer — branch: t016-slack-baseline — depends on: — — budget: $3 · spent: $0

## Blocked
-

## Ready to merge
- [T-017] Shared PGlite test template — PR #21 — branch: t017-shared-test-db-template — budget: $4 · spent: $2.88 — round 1/3 — gates: verify OK · core 5/5, api 5/5, stress 3/3 (impl) · test PASS AC1–6 · review APPROVE (4 minor: fallback test not run in CI, check 2-core CI time, helpers in dist, crashed run leaves a temp dir). Added by the coordinator with Andrei's approval (D-025). Merge before T-008.

## Done
- [T-006] Seed + demo reset — PR #18 merged 2026-12-07 — spent $4.91 of $5 — 2 rounds. demo:reset on real Postgres still unverified (run on a disposable Neon branch before the hosted demo)
- [T-007] Read queries — PR #19 merged 2026-12-07 — spent $3.66 of $5 — 1 round
- [T-005] Auth — PR #15 merged 2026-12-06 (+ SPEC v1.1 / D-024, PR #17) — spent $8.50 of $10 — 3 rounds
- [T-004] Actions, policy, events — PR #14 merged 2026-12-06 — spent $7.47 of $10 — 2 rounds. Real-PG race test still unverified (gate for T-008)
- [T-003] Ontology schema, migrations, test DB helper — PR #12 merged 2026-12-06 — spent $4.88 of $10 — 1 round. AC6 (real Postgres) still unproven: run with TEST_DATABASE_URL
- [T-002] Monorepo scaffold, verify.sh, CI — PR #10 merged — spent $4.79 of $10 — 2 rounds
- [T-001] Cost capture (calibration) — PR #6 merged 2026-11-30 — spent $1.50 of $5 — 1 round. Scripts merged without +x; call them via `bash`
- [A0] System setup — agents, run-agent.sh, protect-paths hook (PR #4), golden + agent cases (PR #5) — 2026-11-30
- [A3b] Golden GC-01..GC-14 and agent AQ-01..AQ-05 cases — 2026-11-30 (D-022)
- [A4] Tickets — Andrei + Claude (ticket writer) — `tickets/` T-001..T-016 — G4 approved 2026-11-30 (D-017 to D-019)
- [A3] Spec + golden cases — Andrei + Claude (spec writer) — `docs/SPEC.md` v1 — G3 approved 2026-11-30 (D-012 to D-016)
- [A1] Business understanding — Andrei + Claude (business analyst) — `docs/BUSINESS.md` — G1 approved 2026-11-29
- [A2] Architecture — Andrei + Claude (architect) — `docs/ARCHITECTURE.md` v2 — G2 approved 2026-11-29 (D-005 to D-011)
- [A0a] Repo skeleton and workflow — Andrei + Claude — 2026-11-29

<!--
Entry format for execution tickets:
- [T-012] <title> — <agent> — branch: t012-<slug> — depends on: T-011 — budget: $3 · spent: $1.20 — round 1/3
-->
