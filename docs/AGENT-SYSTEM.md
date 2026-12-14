# Agent system: how this repo is built by agents

*As-built map of the agent machinery, written 2026-12-14. **Rules** live in `docs/WORKFLOW.md` (stable, changes need Andrei's approval). This file describes **what exists and how it runs**, and links to the files. If the two disagree, WORKFLOW.md wins. Update this file whenever an agent, script, hook or skill is added or changed.*

---

## 1. The system at a glance

```
                    ┌──────────────────── Phase A: planning (once per release) ───────────────────┐
 Andrei ──► VISION ─► business analyst ─► architect ─► spec-writer ─► ticket-writer ─► tickets/ + board
                       BUSINESS.md   G1   ARCHITECTURE.md G2  SPEC.md + golden G3   T-NNN.md      G4
                    └──────────────────────────────────────────────────────────────────────────────┘

                    ┌──────────────────── Phase B: execution loop (per ticket) ───────────────────┐
 TASKS.md ──► coordinator (main session) ── brief ──► scripts/run-agent.sh ──► headless agent run
   ▲             │  picks READY tickets (≤ 2 at once),         in .claude/worktrees/<branch>
   │             │  one worktree + branch each
   │             ▼
   │   implementer ─► tester ─► reviewer ─► security-reviewer (if security-relevant)
   │        └────── any FAIL → next round with the failing report (max 3) ──────┘
   │             │ all PASS
   │             ▼
   └── board, ledger ◄── coordinator pushes branch, opens PR ──► CI (verify.sh) ──► Andrei merges
                    └──────────────────────────────────────────────────────────────────────────────┘

 Every agent ─► docs/LEARNINGS.md ─► retros/ (planned) ─► hook | test | skill | CLAUDE.md rule
```

---

## 2. Agents

Defined in `.claude/agents/*.md`: frontmatter (name, description, tools, model), then purpose, inputs, procedure, outputs, and "never" rules.

| Agent | Phase | Model | Tools (definition) | Writes | Launched by |
|---|---|---|---|---|---|
| (business analyst) | A1 | — | — | `docs/BUSINESS.md` | Andrei with Claude, interactive. **No definition file.** |
| `architect` | A2 | opus | Read, Grep, Glob, Write, Edit, WebSearch, WebFetch | `docs/ARCHITECTURE.md` | Andrei, interactive |
| `spec-writer` | A3 | opus | same as architect | `docs/SPEC.md`, proposed golden cases | Andrei, interactive |
| `ticket-writer` | A4 | opus | Read, Grep, Glob, Write, Edit | `tickets/`, proposed board | Andrei, interactive |
| `coordinator` | B | opus | Read, Grep, Glob, Write, Edit, Bash | `TASKS.md`, `ledger/`, `runs/`, briefs, PRs, spec deviations | Andrei: `claude --agent coordinator` |
| `implementer` | B | opus | Read, Grep, Glob, Edit, Write, Bash | product code, tests, `reports/T-NNN-impl.md` | coordinator, headless |
| `tester` | B | **sonnet** | Read, Grep, Glob, Edit, Write, Bash | new tests, `reports/T-NNN-test.md` | coordinator, headless |
| `reviewer` | B | opus | Read, Grep, Glob, Write, Bash | `reports/T-NNN-review.md` only | coordinator, headless |
| `security-reviewer` | B | opus | Read, Grep, Glob, Write, Bash | `reports/T-NNN-security.md` only | coordinator, headless |

Verdicts each role returns: implementer `done | blocked`, tester `PASS | FAIL`, reviewer `APPROVE | CONCERN` (plan mode) and `NO BLOCKERS | BLOCKERS` (code mode), security-reviewer `PASS | FINDINGS` with severities.

**Usage in release v1** (`ledger/costs.csv`, 94 runs, $74.68): implementer 34 runs / $47.01 · reviewer 27 / $16.58 · tester 17 / $5.29 · security-reviewer 12 / $5.47 · eval runner 4 / $0.32.

---

## 3. Orchestration: how one ticket runs

The coordinator's full procedure is in `.claude/agents/coordinator.md`. In order:

| Step | Who | What happens | Files |
|---|---|---|---|
| 0 | coordinator | Sync `main`, mark merged PRs Done, find tickets whose dependencies are all Done (wave order from `tickets/README.md`), start up to 2 | `TASKS.md` |
| 0 | coordinator | `git worktree add .claude/worktrees/tNNN-<slug> -b tNNN-<slug> main` | worktree, branch |
| 0 | coordinator | Write the brief: pointers to ticket + spec sections, worktree, budget, round, what to return | `runs/T-NNN/rN-<role>.brief.md` from `briefs/_TEMPLATE.md` |
| 1 | implementer (plan only) → reviewer (plan mode) | **High-risk tickets only.** `CONCERN` escalates to Andrei | ticket "Plan" section, reports |
| 2 | implementer | Plan → code → `scripts/verify.sh` + ticket Verify steps → commit → report | `reports/T-NNN-impl.md` |
| 3 | tester | Runs acceptance criteria and golden cases itself, adds missing tests | `reports/T-NNN-test.md` |
| 4 | reviewer | Fresh-context diff review against ticket and spec | `reports/T-NNN-review.md` |
| 4s | security-reviewer | Only if the ticket is marked security-relevant | `reports/T-NNN-security.md` |
| — | coordinator | After **every** run: log cost, update board, check the gate on the report's evidence | `ledger/costs.csv`, `TASKS.md` |
| 5 | coordinator | All gates pass → push branch, `gh pr create` (body links reports and spend), board → "ready to merge" | PR |
| — | coordinator | Any gate fails → back to step 2 with the failing report in the brief. Round 3 fails → escalate | `runs/T-NNN/r2-*`, `r3-*` |
| 6 | Andrei | Reads the PR, CI runs `verify.sh`, merges. Coordinator removes the worktree | `main` |
| — | coordinator | End of session: commits board/ledger/runs on `coord-YYYY-MM-DD`, opens a "Board update" PR | PR |

**Headless runs** (`scripts/run-agent.sh <ticket> <round> <role> <worktree> <max_usd>`):
- `claude -p --agent <role> --output-format json --permission-mode dontAsk --allowedTools <role allowlist> --max-budget-usd <remaining ticket budget>`, brief on stdin, run inside the ticket worktree.
- Output: `runs/T-NNN/rN-<role>.json` (cost, tokens, final message) and `.stderr`. Cost goes to the ledger with `scripts/log-cost.sh`. `scripts/ticket-cost.sh` sums spend per ticket.
- The coordinator never uses the Agent tool for ticket work, so every run is measured (D-018, D-020).

**Parallelism:** decided by the dependency graph and waves in `tickets/README.md`. Max 2 tickets at once, launched as background Bash runs. The coordinator waits for both before gate-checking.

**Escalation format:** `ESCALATION T-NNN (round N/3, spent $X of $Y) / Why / Evidence / Options / Recommendation`.

---

## 4. Verification stack (cheapest first)

| Layer | What | When | Blocking? | Where |
|---|---|---|---|---|
| Self-check | Implementer runs `verify.sh` + ticket Verify steps after each meaningful change | During every implementer run | Yes, for the report | `CLAUDE.md`, `implementer.md` |
| `verify.sh` | structure → no secrets → protected paths untouched by branch → typecheck → lint → test → build → e2e (Playwright) → golden | Locally, and in CI on every PR to `main` | Yes | `scripts/verify.sh`, `.github/workflows/verify.yml` |
| Golden cases | GC-01..GC-14, the definition of done, owned by Andrei | Inside `verify.sh` (runner from T-013) | Yes | `evals/golden/`, `tests/golden/` |
| Independent agents | tester, reviewer, security-reviewer with fresh context; never fix code | Every ticket (security: when marked) | Yes, per gate | `reports/` |
| Agent Q&A eval | AQ-01..AQ-05, 5 runs each: tool check + fact check + LLM judge (Opus judges the model under test). Pass = 5/5 checks, ≥ 4/5 judge | On demand: `npm run eval:agent`, before G5 and demos | No (release evidence) | `evals/agent/`, `reports/eval-agent-*.md` |
| G5 acceptance | Andrei runs viewers through the user journey against a fictional Slack baseline | Before release | Yes, by Andrei | `evals/acceptance/` |

---

## 5. Enforcement: what stops an agent

From strongest to weakest:

| Layer | Mechanism | Covers |
|---|---|---|
| Per-run tool allowlist | `run-agent.sh` sets `--allowedTools` per role. Headless runs can't ask, so anything not listed is denied | Reviewers can only write reports. Implementer/tester can run `npm`, `npx`, `scripts/*`, `git add/commit` |
| Project permissions | `.claude/settings.json` **deny**: edit golden set or VISION, read `.env*`/secrets, `git push --force`, `rm -rf`. **ask**: `git push`, `git merge`, package installs | Everyone, interactive or headless |
| PreToolUse hook | `.claude/hooks/protect-paths.sh`: blocks writes to `evals/golden/`, `evals/agent/`, `VISION.md`, `.claude/settings*`, hooks. `TASKS.md` is coordinator-only. Reviewers write only `reports/`. Coordinator stays out of ticket worktrees | Named agents. Bash is checked by text ("a guard, not a sandbox") |
| `verify.sh` protected-paths step | Fails a branch whose diff touches protected paths | Every PR, in CI |
| Budget cap | `--max-budget-usd` per run; ticket budget in the ticket file; release budget $130 | Cost |
| Rules | `CLAUDE.md` (every agent) and each agent definition's "Never" section | Everything else. Weakest layer |

---

## 6. Human touchpoints (Andrei)

- **Gates:** G1 business, G2 architecture, G3 spec + golden cases, G4 tickets, G5 acceptance. Approvals logged in `docs/DECISIONS.md`.
- **Owns:** `evals/golden/`, `evals/agent/`, `docs/VISION.md`, `.claude/settings.json`, hooks, budgets.
- **Merges every PR to `main`**, including the coordinator's board PRs.
- **Receives escalations:** 3 failed rounds, over budget, spec conflict, high security finding, plan `CONCERN`, anything irreversible, suspected prompt injection.
- **Runs** deploys and real-Postgres checks (`docs/DEPLOY.md`).

---

## 7. Learning loop

| Stage | Artifact | Status (2026-12-14) |
|---|---|---|
| Capture | Each agent appends one entry per mistake to `docs/LEARNINGS.md` (what went wrong, root cause, fix, proposed system fix) | **Running:** 29 entries |
| Decide | Durable choices in `docs/DECISIONS.md` (append-only) | **Running:** D-001..D-027 |
| Measure | `ledger/costs.csv` per run; `ledger/metrics.md` scoreboard | Ledger running; **scoreboard empty**; `human_interventions` always 0 |
| Consolidate | `retros/YYYY-MM-DD.md` from `retros/_TEMPLATE.md` | **Not started:** 0 retros |
| Apply | hook / test > skill > `CLAUDE.md` rule | Only via product tickets (T-017 test infra). No changes to `.claude/`, `run-agent.sh` or briefs since 2026-11-30 |

**Skills:** none yet (`.claude/skills/` holds only `.gitkeep`).
**Workflows:** no Claude workflow scripts. The only automated workflow is GitHub Actions `verify` on PRs. The "workflow" is the coordinator loop above.

The candidate fixes from repeated learnings are listed in Andrei's playbook (`Trinity/learning/agentic-engineering-playbook.md` §4, outside this repo).

---

## 8. Where things live

| Path | Contents | Writer |
|---|---|---|
| `CLAUDE.md` | Rules every agent reads | Andrei |
| `.claude/agents/` | Agent definitions | Andrei (agents propose) |
| `.claude/settings.json`, `.claude/hooks/` | Permissions and enforcement | Andrei only |
| `.claude/worktrees/` | One worktree per ticket in flight | coordinator creates, agents work inside |
| `docs/` | VISION, BUSINESS, ARCHITECTURE, SPEC, WORKFLOW, DECISIONS, LEARNINGS, DEPLOY, ROADMAP, this file | per WORKFLOW §5 |
| `tickets/` | T-NNN tickets, index, waves, coverage | ticket-writer |
| `TASKS.md` | The board, and the coordinator's memory | coordinator only |
| `briefs/_TEMPLATE.md` | Brief template | Andrei |
| `runs/T-NNN/` | Brief, JSON result, stderr per run | coordinator, run-agent.sh |
| `reports/` | Per-ticket reports by role; templates in `reports/_templates/`; agent eval reports | each role |
| `evals/` | `golden/`, `agent/`, `acceptance/` | Andrei |
| `ledger/` | `costs.csv`, `metrics.md` | coordinator, scripts |
| `retros/` | Retro template | coordinator drafts, Andrei approves |
| `scripts/` | `verify.sh`, `run-agent.sh`, `log-cost.sh`, `ticket-cost.sh` | tickets |
| `.github/workflows/verify.yml` | CI | tickets |

## 9. How to run it

```bash
claude --agent coordinator
```

The coordinator reads the board, reconciles anything in flight (worktrees, `runs/`, open PRs), summarizes in 3–5 lines, then runs the loop until no ticket is ready. It ends with a loop report and a board PR for Andrei to merge.
