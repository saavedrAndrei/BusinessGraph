# TASKS: the board

*Written by the coordinator only. This is the coordinator's memory: if its session restarts, it rereads this file and carries on.*
*Detail lives in `tickets/T-xxx.md`. This board is the index.*

Current phase: **B: execution, W8 (T-011 ∥ T-014) ready to merge; next W9 (T-012, then T-013 ∥ T-015)** · Release: v1 · Demo: 2026-12-14 · Release budget: $130 · Spent: $60.32

## Now
-

## Next
- [T-012] Web editing — implementer — branch: t012-web-editing — depends on: T-011 — budget: $5 · spent: $0
- [T-013] Golden runner — implementer — branch: t013-golden-runner — depends on: T-006, T-009, T-012 — budget: $5 · spent: $0
- [T-015] Deploy Vercel + Neon — implementer + Andrei — branch: t015-deploy-vercel-neon — depends on: T-012 — budget: $5 · spent: $0
- [T-016] Slack baseline — implementer — branch: t016-slack-baseline — depends on: — — budget: $3 · spent: $0

## Blocked
-

## Ready to merge
- [T-011] Web board — PR #28 — branch: t011-web-board — budget: $5 · spent: $4.18 — round 2/3 — gates: test PASS (AC1–6, GC-01/02/03/08/12 UI, GC-13 step 3) · review APPROVE (2 majors fixed in R2) · security PASS (2 lows fixed in R2) · CI green. Merge FIRST.
- [T-014] Agent eval runner — PR #29 — branch: t014-agent-eval-runner — budget: $5 · spent: $5.16 incl. $0.23 smoke model cost (agent runs $4.93) — round 2/3 — gates: test PASS (AC1–5) · review APPROVE (2 majors fixed in R2) · security PASS · smoke AQ-01×1 tool/fact/judge pass · CI green. R2 implementer hit its cap; coordinator finished checks. NEEDS ANDREI: AQ-05 false-fail decision (runner strips quoted tool titles = SPEC §7 deviation, or reword the case file). Full eval (5×5, ~$2) to schedule with Andrei before G5. After #28: coordinator merges main locally (LEARNINGS L-025).

## Done
- [T-010] Web sign-in + shell — PR #25 merged 2026-12-07 — spent $2.87 of $5 — 1 round (+ coordinator CI fix, L-022)
- [T-009] MCP server — PR #26 merged 2026-12-07 — spent $5.00 of $10 — 1 round. C-05 deviation (SDK plain-text input errors) approved by Andrei at merge
- [T-008] API routes — PR #23 merged 2026-12-07 — spent $4.54 of $5 — 1 round. Real-PG race test still SKIPPED (gate before T-015)
- [T-017] Shared PGlite test template — PR #21 merged 2026-12-07 — spent $2.88 of $4 — 1 round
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
