# Roadmap: setup checklist and build sequence

*Written 2026-11-29 at the end of the agentic engineering foundations session. Start here in the next session.*

---

## Part 1: Setup checklist (what's still missing before the system can run)

### Done
- [x] Repo skeleton, own git repo (`main`), `.gitignore`
- [x] `README.md`, `CLAUDE.md`, `docs/WORKFLOW.md`
- [x] Planning templates: `BUSINESS.md`, `ARCHITECTURE.md`, `SPEC.md`
- [x] `DECISIONS.md` (D-001 to D-003), `LEARNINGS.md`
- [x] `TASKS.md`, ticket template, report templates (impl, test, review, security)
- [x] `evals/` (golden folder + format), `ledger/` (costs.csv, metrics.md), retro template
- [x] Shared permissions in `.claude/settings.json`, `scripts/verify.sh` (structure checks only)

### 1. Agents (`.claude/agents/*.md`)
For each: purpose, when to use it, allowed tools, model, inputs it reads, outputs it writes, what it must never do, and the exact return format.
- [x] `coordinator` (draft, 2026-11-30): main session via `claude --agent coordinator`, headless runs (D-020)
- [ ] `business-analyst` (next release; G1 was done in session)
- [x] `architect` (approved with G2)
- [x] `spec-writer` (draft, 2026-11-30)
- [x] `ticket-writer` (draft, 2026-11-30)
- [x] `implementer` (draft, 2026-11-30)
- [x] `tester` (draft, 2026-11-30)
- [x] `reviewer` (draft, 2026-11-30; plan + code modes)
- [x] `security-reviewer` (draft, 2026-11-30)
- [x] Models: Opus for coordinator, architect, spec/ticket writers, implementer, reviewer, security; Sonnet for tester

### 2. Coordinator mechanics
- [x] Brief template: `briefs/_TEMPLATE.md`
- [x] Start: `claude --agent coordinator`; loop in `.claude/agents/coordinator.md`; runs via `scripts/run-agent.sh`
- [x] Gate-check procedure (in coordinator.md)
- [x] Worktrees `.claude/worktrees/tNNN-<slug>`, max 2 tickets in parallel

### 3. Enforcement (hooks)
- [x] `.claude/hooks/protect-paths.sh` (PreToolUse on Edit/Write/Bash, fails closed; tested with 20 simulated calls) + `verify.sh` fails ticket branches touching protected paths
- [ ] After G2: run formatter/lint after each edit
- [ ] After G2: run `scripts/verify.sh` when an implementer says it's done; block "done" if it fails

### 4. Owner inputs (Andrei)
- [x] v1 demo deadline: 2026-12-14
- [ ] Weekly hours
- [x] Default per-ticket budget: $5 ($10 high-risk); release budget $130. Monthly hosting budget: open
- [x] Cost capture: scripted from headless JSON (T-001)
- [ ] Confirm Fourth Age IP / side-project terms
- [ ] After release 1: move agent runs to Andrei's personal Claude subscription (D-021)
- [ ] Product name (optional, can wait)

### 5. Repo and CI
- [x] First commit of the skeleton
- [x] Private GitHub repo + push (saavedrAndrei/BusinessGraph)
- [ ] CI later (after G2): run `scripts/verify.sh` on every pull request; later a reviewer agent on PRs

### 6. Dry run (prove the system before real work)
- [ ] T-001 (cost capture, real but low-risk; D-019) through the whole loop: brief → implementer → tester → reviewer → coordinator updates board and ledger
- [ ] Confirm in a real headless run that the hook and `--allowedTools` behave as in the simulation
- [ ] Log what broke in `LEARNINGS.md` and fix it before A1

---

## Part 2: Build sequence (how we execute)

| # | Step | Who | Output | Gate | What gets updated in the system after |
|---|---|---|---|---|---|
| 0 | **Setup** (Part 1) | Andrei + Claude | Agents, hooks, inputs, dry run | System ready | `LEARNINGS.md` from the dry run |
| 1 | **Business understanding** | Andrei + business analyst | `BUSINESS.md`: user, decision, value, metrics, riskiest assumptions | **G1** | Release one-sentence goal |
| 2 | **Architecture** | Architect | `ARCHITECTURE.md`: stack, data model (actor = person or agent), permissions, verification | **G2** | `verify.sh` real checks, stack hooks, `CLAUDE.md` commands, `src/` scaffold, CI |
| 3 | **Spec + golden cases** | Spec writer | `SPEC.md`: journey, stories, contracts, acceptance criteria, proposed golden cases | **G3** | Andrei copies approved cases into `evals/golden/` |
| 4 | **Tickets** | Ticket writer | `tickets/T-xxx.md` with dependencies, risk, Verify, budget; `TASKS.md` | **G4** | Board ready |
| 5 | **Execution loop** | Coordinator → implementers → tester → reviewer (→ security) | Code, reports, ledger | Automatic checks | First ticket alone to calibrate, then parallel on ready tickets |
| 6 | **Integration + acceptance** | Tester, then Andrei | End-to-end run of the user journey | **G5** | Merge to `main`, metrics for the release |
| 7 | **Weekly retro** (from step 0 onward) | Coordinator drafts, Andrei approves | `retros/YYYY-MM-DD.md` | Andrei approves fixes | Hooks, tests, skills, `CLAUDE.md` |
| 8 | **Show it** | Andrei | Demo to a real user; write-up with the numbers (Mission #1 on the site) | — | Next release from feedback |

**After v1:** v2 puts the agents that built the product on their own graph as lanes. The build system becomes the first user of the product.
