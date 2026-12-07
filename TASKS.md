# TASKS: the board

*Written by the coordinator only. This is the coordinator's memory: if its session restarts, it rereads this file and carries on.*
*Detail lives in `tickets/T-xxx.md`. This board is the index.*

Current phase: **B: execution, W10 (T-013 ∥ T-015) ready to merge; then Andrei deploys (DEPLOY.md), full agent eval, G5** · Release: v1 · Demo: 2026-12-14 · Release budget: $130 · Spent: $74.68

## Now
-

## Next
- Andrei: real-Postgres gate on a disposable Neon branch (DEPLOY.md §3: T-003 migrations, T-004/T-008 race, T-006 demo:reset), then migrate, seed, Vercel import, smoke (DEPLOY.md §4–§8). Read Vercel Hobby terms before sharing the URL (D-027)
- Full agent eval 5×5 (~$2) with Andrei before G5 · Andrei reads evals/acceptance/README.md before G5

## Blocked
-

## Ready to merge
- [T-013] Golden runner — PR #35 — branch: t013-golden-runner — budget: $5 · spent: $2.50 — round 2/3 — gates: test PASS (14/14 ×2, "GC-14 has no test" proven on real dir) · review APPROVE (major: misnamed golden file now fails; token edges fixed R2). Follow-up: Playwright API seeds from the real clock (optional CG_DEMO_NOW).
- [T-015] Deploy config Vercel + Neon — PR #36 — branch: t015-deploy-vercel-neon — budget: $5 · spent: $5.24 (over by $0.24: high-risk plan reviewed twice) — round 2/3 — gates: plan CHANGES/FAIL→fixed R2 · review APPROVE · security PASS · coordinator closed guard bypass (?host=, empty host). D-027 / SPEC v1.3. Follow-ups: security headers, CG_LOCAL_DEV warning on Vercel, HEAD export, local bundle-secret check. Nothing deployed yet.

## Done
- [T-012] Web editing — PR #32 merged 2026-12-07 — spent $4.67 of $5 — 2 rounds
- [T-016] Slack baseline — PR #33 merged 2026-12-07 — spent $1.86 of $3 — 2 rounds
- [T-014] Agent eval runner — PR #29 merged 2026-12-07 — spent $5.24 of $5 (over by $0.24: smoke model calls $0.31) — 2 rounds. D-026 / SPEC v1.2 (AQ-05 runner fix). Full eval 5×5 (~$2) still to run before G5
- [T-011] Web board — PR #28 merged 2026-12-07 — spent $4.18 of $5 — 2 rounds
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
