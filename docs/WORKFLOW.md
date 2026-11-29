# Workflow: how the agent system builds this product

*Stable document. Changes need Andrei's approval and a line in `DECISIONS.md`.*

**Principle:** agents execute; Andrei owns the definition of done, the evidence of done, the irreversible decisions, and the limits (permissions and budget). Agents coordinate through artifacts, not chat.

---

## 1. Roles

| Role | Does | Writes | Never |
|---|---|---|---|
| **Andrei (owner)** | Approves gates, owns golden set, permissions, budget, merges to `main`, acceptance tests | `evals/golden/`, approvals in `DECISIONS.md` | — |
| **Coordinator** | Reads the board, launches agents, checks gate results, updates the truth, writes briefs | `TASKS.md`, `ledger/costs.csv`, spec updates (with approval) | Write product code; judge code itself |
| **Business analyst** | Works with Andrei from first principles: user → decision → value | `docs/BUSINESS.md` | — |
| **Architect** | Proposes stack, data model, components, trade-offs | `docs/ARCHITECTURE.md` | — |
| **Spec writer** | Turns business + architecture into stories, contracts, acceptance criteria | `docs/SPEC.md`, proposed golden cases | Edit `evals/golden/` directly |
| **Ticket writer** | Splits the spec into small, verifiable tickets with dependencies | `tickets/`, initial `TASKS.md` draft | — |
| **Implementer** | Plans, codes, self-verifies, reports | `src/`, tests, `reports/T-xxx-impl.md` | Edit spec, golden set, board |
| **Tester** | Runs the app against acceptance criteria and golden set | `reports/T-xxx-test.md`, new tests | Fix product code |
| **Reviewer** | Reviews the diff with fresh context | `reports/T-xxx-review.md` | Fix product code |
| **Security reviewer** | Reviews permissions, data handling, dependencies, injection risks | `reports/T-xxx-security.md` | Fix product code |

Agent definitions (tools, model, permissions) live in `.claude/agents/`.

---

## 2. Phase A: Planning (once per release, gated)

| Step | Who | Produces | Gate |
|---|---|---|---|
| A0 | Andrei | `VISION.md`, repo skeleton | — |
| A1 | Andrei + business analyst | `BUSINESS.md` | **G1: Andrei approves** |
| A2 | Architect | `ARCHITECTURE.md` | **G2: Andrei approves** |
| A3 | Spec writer | `SPEC.md` + proposed golden cases | **G3: Andrei approves; Andrei copies golden cases into `evals/golden/`** |
| A4 | Ticket writer | `tickets/T-xxx.md` + `TASKS.md` draft | **G4: Andrei approves** |

A mistake here is copied into every ticket downstream. Gates in Phase A are never skipped.

---

## 3. Phase B: Execution loop (per ticket, autonomous)

```
Coordinator reads TASKS.md → picks every READY ticket (all dependencies done)
  for each ready ticket, in parallel, each in its own worktree:
    1. Implementer: plan → (risky? plan review) → code → self-verify → report
    2. Tester:      acceptance criteria + golden set → report
    3. Reviewer:    fresh-context diff review → report
    4. Security:    only if ticket is marked security-relevant → report
  Coordinator checks gate results:
    all pass          → ticket "ready to merge", update board, ledger, spec if deviated
    something fails   → back to Implementer with the failing report (max 3 rounds)
    3 failures / over budget / spec conflict → ESCALATE to Andrei
  Repeat until no ready tickets remain.
```

**Merge:** Andrei merges ready tickets to `main` (or approves the coordinator to). After a set of merges: integration run, then **G5: Andrei's acceptance test** of the user journey.

### Handoff rules
- **Trigger:** an agent's return message wakes the coordinator. **Truth:** the artifacts.
- **Gate checks are results, not claims.** "Tests pass" means a report shows the command and its output.
- **Briefs are pointers, not dumps:** ticket ID, spec sections, branch, budget, what to return.
- **Dependent tickets** start from `main` with their dependencies merged. They don't read other agents' conversations.
- **Spec stays true:** any deviation is folded into `SPEC.md` by the coordinator before dependent tickets start (Andrei approves significant ones).

### Plan before code
- Every implementer writes a plan first (files, approach, tests to write first) in its report.
- Tickets marked `risk: high` (data model, auth/permissions, many files, irreversible) → plan reviewed by Andrei or the reviewer before coding.

### Self-verification
- Every ticket defines its **Verify** steps. The implementer runs them plus `scripts/verify.sh` after each meaningful change, not only at the end.
- Self-verification never replaces the independent tester and reviewer.

---

## 4. The compounding loop

**Capture (immediately):** every failure, wrong assumption, or human correction → one entry in `docs/LEARNINGS.md`.

**Consolidate (weekly):** review `LEARNINGS.md` + `ledger/` → `retros/YYYY-MM-DD.md`. Turn each pattern into the **strongest** fix available:

1. **Hook or test** (enforced automatically) → `.claude/hooks/`, `.claude/settings.json`, tests
2. **Skill** (repeatable procedure) → `.claude/skills/`
3. **Rule** (prose, weakest) → `CLAUDE.md`

Agents propose system changes; Andrei approves them. Prune `CLAUDE.md` when a hook or test makes a rule redundant.

---

## 5. Artifact ownership and update rules

| Artifact | Type | Written by | Rule |
|---|---|---|---|
| `docs/VISION.md` | Stable | Andrei | Changes rarely, by Andrei |
| `docs/WORKFLOW.md`, `CLAUDE.md` | Stable | Andrei (agents propose) | Via weekly retro |
| `docs/BUSINESS.md`, `ARCHITECTURE.md`, `SPEC.md` | Stable after gate | Their agent, then coordinator for spec deviations | Changes after the gate need Andrei's approval |
| `evals/golden/` | Protected | **Andrei only** | Blocked for agents in `.claude/settings.json` |
| `TASKS.md` | Live | **Coordinator only** | Single writer |
| `tickets/T-xxx.md` | Stable after G4 | Ticket writer; implementer fills "Plan" | Scope changes via coordinator |
| `reports/T-xxx-*.md` | Per task | The agent of that role | Written once per round |
| `docs/DECISIONS.md`, `LEARNINGS.md`, `ledger/costs.csv` | Append-only | Anyone (per role) | Never edit old entries |
| `retros/` | Weekly | Coordinator drafts, Andrei approves | One per week |

---

## 6. Limits

- **Budget:** each ticket has a budget in its file. Over budget → stop and escalate. Release budget in `ledger/metrics.md`.
- **Permissions:** shared rules in `.claude/settings.json`; per-agent tools in `.claude/agents/`. Least privilege by default.
- **Isolation:** every implementer works in its own branch/worktree. Only Andrei merges to `main` and pushes.
- **Human authority:** pushes, deploys, deleting data, changing permissions, and anything public need Andrei.

## 7. Escalation: when the system stops for Andrei
- A gate in Phase A or G5.
- A ticket fails 3 rounds, exceeds budget, or conflicts with the spec.
- A significant spec deviation.
- Any security finding marked high.
- Anything irreversible.
