# Tickets: release 1

*Written by the ticket writer (`.claude/agents/ticket-writer.md`), drafted by Claude with Andrei on 2026-11-30. **Approved by Andrei (G4) on 2026-11-30.** Source: `docs/SPEC.md` v1 (G3).*

**Demo deadline: 2026-12-14** · 16 tickets (7 high-risk) · ticket budgets $103 · release budget **$130** (tickets + agent eval runs + ~15% contingency)

## Index

| Ticket | Title | Depends on | Risk | Sec | Budget |
|---|---|---|---|---|---|
| [T-001](T-001-cost-capture.md) | Cost capture from headless runs (**calibration**) | — | low | no | $5 |
| [T-002](T-002-monorepo-scaffold.md) | Monorepo scaffold, real verify.sh and CI | T-001 | high | no | $10 |
| [T-003](T-003-ontology-schema.md) | Ontology schema, migrations, test DB helper | T-002 | high | no | $10 |
| [T-004](T-004-actions-policy-events.md) | Action registry, write policy, event log | T-003 | high | yes | $10 |
| [T-005](T-005-auth.md) | Auth: demo sessions, agent tokens, AuthProvider | T-003 | high | yes | $10 |
| [T-006](T-006-seed-demo-reset.md) | Seed fixture and demo reset | T-004, T-005 | low | no | $5 |
| [T-007](T-007-read-queries.md) | Read queries and freshness | T-004 | medium | yes | $5 |
| [T-008](T-008-api-routes.md) | API routes, errors, logging | T-005, T-006, T-007 | high | yes | $5 |
| [T-009](T-009-mcp-server.md) | Read-only MCP server (stdio) | T-008 | high | yes | $10 |
| [T-010](T-010-web-signin-shell.md) | Web: sign-in and shell | T-008 | medium | yes | $5 |
| [T-011](T-011-web-board.md) | Web: project board | T-010 | medium | yes | $5 |
| [T-012](T-012-web-editing.md) | Web: add, move, rename, delete | T-011 | medium | yes | $5 |
| [T-013](T-013-golden-runner.md) | Golden suite runner in verify.sh | T-006, T-009, T-012 | medium | no | $5 |
| [T-014](T-014-agent-eval-runner.md) | Agent Q&A eval runner | T-006, T-009 | medium | yes | $5 |
| [T-015](T-015-deploy-vercel-neon.md) | Deploy to Vercel + Neon | T-012 | high | yes | $5 |
| [T-016](T-016-slack-baseline.md) | Fictional Slack baseline for acceptance | — | low | no | $3 |

## Dependency graph and waves

```
T-001 ─► T-002 ─► T-003 ─┬─► T-004 ─┬─► T-007 ─┐
                         │          └─► T-006 ─┼─► T-008 ─┬─► T-009 ─┬─► T-014
                         └─► T-005 ────────────┘          │          └──────────┐
                                                          └─► T-010 ─► T-011 ─► T-012 ─┬─► T-013
                                                                                       └─► T-015
T-016 (independent)
```

| Wave | Tickets (parallel within a wave) | Target date |
|---|---|---|
| W1 | T-001 alone (calibrate the loop) | Dec 1 |
| W2 | T-002 | Dec 2 |
| W3 | T-003 | Dec 3 |
| W4 | T-004 ∥ T-005 ∥ T-016 | Dec 4 |
| W5 | T-006 ∥ T-007 | Dec 5 |
| W6 | T-008 | Dec 6 |
| W7 | T-009 ∥ T-010 | Dec 7–8 |
| W8 | T-011 ∥ T-014 | Dec 9 |
| W9 | T-012 | Dec 10 |
| W10 | T-013 ∥ T-015 | Dec 11 |
| G5 | Golden green, agent eval, acceptance test with viewers | Dec 12–13 |
| Demo | | **Dec 14** |

**Critical path (10 tickets):** T-001 → T-002 → T-003 → T-004 → T-006 → T-008 → T-010 → T-011 → T-012 → T-013. There is no slack: one ticket escalating for a day moves the demo unless a later wave absorbs it. First cut if late: T-015 (demo locally instead), then T-014's judge step (keep tool + fact checks).

## Coverage

| Story | Tickets |
|---|---|
| US-01 sign-in | T-005, T-010 |
| US-02 board | T-007, T-008, T-011 |
| US-03 add · US-04 move · US-05 rename/delete | T-004, T-008, T-012 |
| US-06 owner-only writes | T-004, T-008 |
| US-07 freshness | T-007, T-011 |
| US-08 agent over MCP | T-005, T-007, T-008, T-009, T-014 |
| US-09 demo reset | T-006 |

| Golden case | Tickets |
|---|---|
| GC-01, GC-02, GC-03, GC-08 | T-007, T-011, (T-013) |
| GC-04 | T-012 |
| GC-05, GC-07 | T-004, T-008 |
| GC-06 | T-004, T-008, T-012 |
| GC-09, GC-10 | T-008, T-009 (GC-10 also T-007) |
| GC-11 | T-009 |
| GC-12 | T-009, T-011 (probe from T-006) |
| GC-13 | T-005, T-008, T-010 |
| GC-14 | T-006 |
| All, wired into verify.sh | T-013 |
| AQ-01..AQ-05 (scored) | T-014 |

## Before W1 can start (not tickets)
1. **Agent definitions** still missing: coordinator, implementer, tester, reviewer, security reviewer (ROADMAP Part 1 §1), plus the brief template and loop procedure (§2).
2. **Hook** blocking `evals/golden/` and `TASKS.md` edits by non-coordinator agents (§3).
3. **Andrei** copies GC-01..GC-14 into `evals/golden/` and AQ-01..AQ-05 into `evals/agent/`.
4. T-001 replaces the throwaway `T-000` dry run: it's real, small and low-risk, so it calibrates the loop without wasting a day.
