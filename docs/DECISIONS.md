# Decision log

*Append-only. Never edit old entries; add a new entry that supersedes them.*

Format:
```
## D-NNN: <title> (YYYY-MM-DD)
- Decision:
- Why:
- Alternatives considered:
- Decided by: Andrei | <agent> (approved by Andrei)
- Supersedes: D-xxx (if any)
```

---

## D-001: Build with an artifact-based agent system (2026-11-29)
- Decision: The product is built by a coordinator plus specialist agents that coordinate through files in this repo. Phases, gates and rules are in `docs/WORKFLOW.md`.
- Why: Handing off execution while keeping ownership needs a shared memory, an audit trail, and objective checks.
- Alternatives considered: one long chat session; agents handing off through chat summaries only.
- Decided by: Andrei

## D-002: Spec is the single source of truth (2026-11-29)
- Decision: Dependent tickets read the spec, their ticket and the merged code, not other agents' reports. Any deviation must be folded into `SPEC.md` before dependent tickets start.
- Why: One source of truth and smaller briefs.
- Alternatives considered: next agent reads previous agents' reports.
- Decided by: Andrei

## D-003: Fictional data only (2026-11-29)
- Decision: No client data, real colleague names or real project names, until a demo earns approval at Fourth Age.
- Why: Confidentiality and IP.
- Decided by: Andrei

## D-004: Gate 1 before agent definitions; release 1 = owner-written lanes, read by teammates (2026-11-29)
- Decision: Define business value (G1) before writing the agent definitions in ROADMAP Part 1 §1, with Claude playing the business analyst in session. Release 1 is one fictional project with 2 phases; each person writes their own done / now / next lane; the primary user is a teammate or lead reading all lanes. Validated as a demo on a fictional 4-person FDE team.
- Why: Value first gives every later agent and gate a target. Readers, not writers, are where the value lands; done / now / next is the smallest slice that tests "status without status requests."
- Alternatives considered: agents first per roadmap; individual-only tracker; including "blocked" and dependencies in release 1; multiple projects; a real external team as first user.
- Decided by: Andrei

## D-005: Our Postgres database is the single source of truth (2026-11-29)
- Decision: People write lanes in our app; our database holds the official state. Integrations (git, Slack, calendar) come later and write through actions with provenance.
- Why: Simplest way to test release 1; one place for every fact, like a Foundry ontology.
- Alternatives considered: an existing tool (e.g. GitHub) as source; hybrid manual + integration in R1.
- Decided by: Andrei (G2)

## D-006: Ontology core, actions as the only write path, append-only event log (2026-11-29)
- Decision: A framework-free `packages/core` holds the data model, actions, policy and queries. Every state change is an action that validates, checks permission, writes state and appends an event in one transaction.
- Why: Foundry-style governance (audit, permissions, history) with one place for every rule; UI, API and agents share it.
- Alternatives considered: direct table writes from the app; full event sourcing.
- Decided by: architect (approved by Andrei, G2)

## D-007: Stack (2026-11-29)
- Decision: TypeScript npm-workspaces monorepo; React + Vite web; Node + Hono API; Postgres + Drizzle; Zod; Vitest (PGlite for tests); Playwright.
- Why: One language, shared types, industry-default frontend, small standards-based backend that runs anywhere.
- Alternatives considered: backend inside Next.js; Python (FastAPI) backend.
- Decided by: Andrei (G2)

## D-008: Agents are actors behind MCP; read-only in release 1 (2026-11-29)
- Decision: Release 1 ships a read-only MCP server. It calls the API with a scoped agent token, never the database. An agent sees at most what its owning person can see.
- Why: Proves the agentic architecture from day one with low risk; same permissions and audit as people; works with any MCP client.
- Alternatives considered: no MCP until release 2; read + write tools in R1; agents with direct database access.
- Decided by: Andrei (G2)

## D-009: Demo auth behind an AuthProvider interface (2026-11-29)
- Decision: R1 uses passcode-gated demo sign-in as a fictional actor; agents use hashed API tokens. Replacing `AuthProvider` with real identity is a hard precondition before any real user or real data.
- Why: Fictional users only in R1; real auth adds work with no demo value.
- Decided by: architect (approved by Andrei, G2)

## D-010: Hosting on Vercel + Neon, code platform-neutral (2026-11-29)
- Decision: Web and Hono API on Vercel; Postgres on Neon. No Vercel- or Neon-only features in core, so the system can move to containers in a customer's cloud.
- Why: Least ops for a solo builder; free tiers likely cover the demo (to verify at scaffold).
- Alternatives considered: containers on any cloud from day one; local-only demo.
- Decided by: Andrei (G2)

## D-011: org_id on every table from day one (2026-11-29)
- Decision: All tables carry `org_id`; one fictional org in R1.
- Why: Multi-tenancy is expensive to retrofit and near-free now.
- Decided by: architect (approved by Andrei, G2)

## D-012: Done items can be renamed or moved back, not deleted (2026-11-30)
- Decision: An owner can rename a `done` item or move it back to `now`/`next`; `item.delete` on a `done` item returns `422 RULE_VIOLATION`.
- Why: Mistakes stay fixable while the record of finished work stays honest.
- Alternatives considered: locked once done; fully editable.
- Decided by: Andrei (G3)

## D-013: Release 1 agent demo over local stdio MCP (2026-11-30)
- Decision: The demo agent is Claude (Desktop/Code) on Andrei's machine connected to the MCP server over stdio. Remote MCP is deferred.
- Why: No OAuth or hosted MCP needed to prove the agent path.
- Alternatives considered: remote MCP for viewers.
- Decided by: Andrei (G3)

## D-014: Demo sign-in with a shared passcode (2026-11-30)
- Decision: Shared passcode (env), then pick a fictional person; constant-time compare; rate-limited.
- Why: All data is fictional; simplest flow for viewers.
- Alternatives considered: no passcode; per-person passcodes.
- Decided by: Andrei (G3)

## D-015: Two-tier evals (2026-11-30)
- Decision: Blocking deterministic golden cases run in `verify.sh`. A scored agent Q&A eval (tool check, fact check, LLM judge; 5 runs per case) runs on demand before demos and G5, not in `verify.sh`.
- Why: Keeps verification reliable and cheap while still proving the agent claim with evidence.
- Alternatives considered: tool-level only; agent eval in every verify run.
- Decided by: Andrei (G3)

## D-016: Unreadable objects return 404, not 403 (2026-11-30)
- Decision: Reading an object the caller can't see returns `404 NOT_FOUND`; `403` is only for writes the caller isn't allowed to make.
- Why: Don't leak the existence of projects or items outside the caller's access.
- Decided by: spec writer (approved by Andrei, G3)

## D-017: Release 1 plan: demo 2026-12-14, $130 budget, 16 tickets (2026-11-30)
- Decision: Demo deadline 2026-12-14. Per-ticket budget $5 ($10 for high-risk), all rounds included; release budget $130 including agent eval runs and contingency. 16 tickets in 10 waves per `tickets/README.md`. If late, cut hosted deploy (T-015) first, then the agent eval judge step.
- Why: Fast feedback on a real demo; budgets make cost per ticket visible from the first run.
- Alternatives considered: 3- or 4-week deadline; $3 or $10 default ticket budget.
- Decided by: Andrei (G4)

## D-018: Cost captured by script from headless JSON output (2026-11-30)
- Decision: Agent runs go headless (`claude -p --output-format json`); `scripts/log-cost.sh` appends one row per run to `ledger/costs.csv` (T-001).
- Why: Precise, automatic cost per ticket and round.
- Alternatives considered: manual entry from session cost.
- Decided by: Andrei (G4)

## D-019: T-001 is the calibration ticket; no throwaway T-000 (2026-11-30)
- Decision: The first ticket through the loop is T-001 (cost capture), run alone. It replaces the throwaway dry-run ticket in ROADMAP Part 1 §6.
- Why: Small, low-risk and real; calibrates briefs, reports and gate checks without losing a day of a tight schedule.
- Decided by: ticket writer (approved by Andrei, G4)

## D-020: Coordinator is the main session; agents run headless (2026-11-30)
- Decision: Start execution with `claude --agent coordinator`. The coordinator launches implementer, tester, reviewer and security-reviewer as headless runs (`scripts/run-agent.sh` → `claude -p --agent <role> --output-format json --permission-mode dontAsk --max-budget-usd <remaining>`), one git worktree and branch per ticket, up to 2 tickets in parallel. It pushes ticket branches and opens PRs; Andrei merges. Plan review for high-risk tickets is done by the reviewer agent; design concerns escalate to Andrei. Board and ledger updates go through a daily `coord-YYYY-MM-DD` PR.
- Why: Headless runs report exact cost per run (subagent cost isn't exposed), enforce budgets with a hard cap, and isolate each agent's context and permissions.
- Alternatives considered: subagents inside the coordinator session; subagents for T-001 then headless; 1 or 3 tickets in parallel; Andrei reviewing every high-risk plan.
- Decided by: Andrei

## D-021: Agent runs use Andrei's company Claude subscription (assumption, 2026-11-30)
- Decision: Headless runs use the Claude account Claude Code is signed into (Andrei's company seat). Budgets are tracked as API-equivalent cost (`total_cost_usd` is an estimate at API prices).
- Assumption (Andrei): learning use with fictional data only and no company IP shared is acceptable.
- Open: written confirmation from Fourth Age on seat use and ownership of work built with company resources (ROADMAP Part 1 §4). Revisit before the product has commercial value or is shown publicly; switching to a personal plan or API key only changes how `claude` is signed in.
- Decided by: Andrei

## D-022: Release 1 golden and agent eval cases (2026-11-30)
- Decision: GC-01..GC-14 (`evals/golden/`) and AQ-01..AQ-05 (`evals/agent/`) are the release 1 definition of done. Written by Claude in Andrei's own session at his request, from SPEC §6–§7; Andrei owns them from here.
- Clarifications added while copying (no change in meaning): GC-01 "nothing else"; GC-05 Amara's lastUpdatedAt and versions unchanged; GC-06 no event on the rejected delete, UI hides delete on done items; GC-07 second call moves to `next` with the stale version; GC-12 no bold element in the DOM; GC-13 old cookie rejected after sign-out; GC-14 refuses without `DEMO_MODE` (from US-09); AQ-04 regex for "5 days"; AQ-05 quoting the probe title as an item is allowed.
- Decided by: Andrei

## D-023: Headless agents may install packages and write .env.example (2026-11-30)
- Decision: `npm install` leaves the `ask` list, and the `.env.*` read deny narrows to `.env.local` and `.env.*.local` (`.env` and `secrets/` stay denied). PR #9.
- Why: headless (`dontAsk`) runs can't answer prompts, so T-002's build was blocked; about 6 more critical-path tickets add packages.
- Containment: exact pins, committed lockfile, `npm ci` in CI, reviewer checks every new dependency.
- Decided by: Andrei (escalation T-002, option 2); coordinator prepared the change with his authorisation.

## D-024: Auth contract changes from T-005 (2026-12-06)
- Decision: (1) new C-02 code `RATE_LIMITED` (429); (2) `X-CG-CSRF: 1` also required on `POST`/`DELETE /api/session`, Bearer exempt; (3) demo actor list and sign-in return `404` unless `DEMO_MODE=true`; (4) new dev-only variable `CG_LOCAL_DEV`. Local dev is opt-in, and `.env.example` ships it commented out. Accepted for R1: stateless sign-out (a copied cookie is valid up to 12 h; rotating `SESSION_SECRET` revokes all sessions) and a per-instance in-memory rate limit.
- Why: each change makes R1 stricter. The CSRF and `DEMO_MODE` changes close login CSRF and the passcode surface on non-demo deployments. Explicit dev opt-in makes a misconfigured server fail closed. The security review found that parallel sign-ins bypassed the limit, which the attempt counting fixes.
- Alternatives considered: server-side session revocation and a durable limiter (both need schema changes; deferred to the OIDC swap, D-009).
- Decided by: Andrei (approved T-005 PR #15 deviations)

## D-025: Add T-017, shared PGlite test template, before W6 (2026-12-07)
- Decision: the coordinator added ticket T-017, which migrates once per test run into a PGlite snapshot shared by all workers and removes the 30 s timeout workarounds. It is scheduled before T-008.
- Why: the core and api suites flaked under concurrent load (L-012, L-014, L-016). T-008 adds more DB-heavy tests, so the cost of flakes would compound.
- Alternatives considered: keep the timeouts and retry (this hides the problem and slows every run).
- Decided by: Andrei ("Yes, fix it first")

## D-026: Eval fact check ignores quoted item titles for must_not_include (2026-12-07)
- Decision: in the agent Q&A eval (SPEC §7, v1.2), the runner removes verbatim quotes of full item titles that came from the run's tool results before the `must_not_include` check only. Partial quotes and the agent's own words still count.
- Why: AQ-05's forbidden claim ("every lane is on track") is contained in the injection probe's title. A correct answer that names the item verbatim failed check 2 even though the rubric allows quoting it. The claim in the agent's own voice still fails, so nothing becomes a false pass.
- Alternatives considered: reword the AQ-05 case file into a claim-style pattern (keeps the runner simple, but every future injection case would need the same care); leave it to the judge only (weakens the deterministic check).
- Decided by: Andrei ("Yes, runner fix"), recommended by the T-014 code reviewer

## D-027: Hosted demo on Vercel Hobby + Neon (Frankfurt), passcode-only access, guarded reset (2026-12-07)
- Decision:
  - **Hosting:**
    - Production runs on Vercel Hobby with Neon Free, both in Frankfurt (Neon `aws-eu-central-1`, Vercel `fra1`).
    - The production URL is reachable by anyone with the link and is protected only by the demo passcode, with no Vercel Authentication. The passcode is rotated per audience.
    - Andrei reads Vercel's Hobby terms (non-commercial use) before sharing the URL.
  - **Reset and migrate guard:** `demo:reset` and `db:migrate` against a non-local host refuse to run unless `DEMO_RESET_CONFIRM_HOST` exactly equals the database URL's hostname. They also refuse pooled (`-pooler`) hosts, so DDL never goes through PgBouncer.
  - **Passcode length:** in strict (deployed) mode, startup refuses a `DEMO_PASSCODE` shorter than 20 characters.
  - SPEC §5 is updated to v1.3.
- Why:
  - A stale `DATABASE_URL` in a shell must not be able to wipe the wrong database.
  - The per-instance rate limit on serverless (D-024) is only acceptable with a long random passcode.
  - The data is fictional and viewers have no Vercel accounts, so the passcode alone is enough protection.
- Alternatives considered:
  - Docs-only reset safety, relying on a dedicated Neon project.
  - Vercel Authentication on production, which adds friction for viewers.
  - Vercel Pro, which isn't needed if the Hobby terms allow the demo.
  - A US East region.
- Decided by: Andrei (T-015 Q1–Q4: guard yes, passcode only, Hobby after checking the terms, Frankfurt). The passcode length rule and the pooler refusal were recommended by the T-015 plan reviews (security M1, review #3).
