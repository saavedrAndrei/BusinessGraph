# Learnings: failure log

*Append-only. Capture every failure, wrong assumption or human correction right away. The weekly retro turns patterns into system fixes.*

Format:
```
## L-NNN (YYYY-MM-DD) · T-xxx · <agent>
- What went wrong:
- Root cause: missing context / vague ticket / no verification / model error / tool or permission / other
- How it was fixed:
- Proposed system fix: hook | test | skill | CLAUDE.md rule | none
- Status: open | fixed in retro YYYY-MM-DD
```

---

## L-001 (2026-11-30) · T-001 · coordinator
- What went wrong: headless agents can't run `chmod`, so the new scripts were committed without the executable bit, even though the ticket invokes them as `scripts/log-cost.sh ...`.
- Root cause: tool or permission (run-agent.sh allowlist has no chmod / `git update-index --chmod`)
- How it was fixed: tests call scripts via `bash ...`; Andrei sets +x on the branch before merge (PR #6).
- Proposed system fix: allow `Bash(git update-index --chmod=+x *)` for implementer in run-agent.sh, or state "invoke via bash" in tickets.
- Status: open

## L-002 (2026-11-30) · T-001 · coordinator
- What went wrong: I ran a worktree's copy of `log-cost.sh` without `COSTS_CSV`, and it wrote the rows to the worktree's ledger, not the main ledger. I reverted the worktree file right away and re-logged with `COSTS_CSV` set.
- Root cause: other: the script defaults to the ledger next to the script; I assumed it used the current directory.
- How it was fixed: always pass `COSTS_CSV=<main>/ledger/costs.csv` until T-001 is merged; after merge, run main's copy.
- Proposed system fix: test, or a small follow-up on review minor #1 (default to the main worktree's ledger).
- Status: open

## L-003 (2026-11-30) · T-001 · coordinator
- What went wrong: the protect-paths hook blocked read-only Bash commands and a heredoc brief because their text mentioned protected paths.
- Root cause: tool or permission (the hook pattern-matches the command text, not the write target).
- How it was fixed: wrote briefs with the Write tool and read files with Read.
- Proposed system fix: hook: match only write verbs (>, tee, mv, cp, rm, sed -i) aimed at protected paths.
- Status: open

## L-004 (2026-11-30) · T-002 · implementer
- What went wrong: the T-002 plan and build brief assumed `npm install` and writing `.env.example` would work in the headless build run. Both were denied. `.claude/settings.json` puts `Bash(npm install:*)` under `ask`, and `--permission-mode dontAsk` turns that into deny. `Read(./.env.*)` also blocks Write to `.env.example`. My first install attempt also used a pipe (`| tail`), which the allowlist doesn't cover. I stopped as blocked instead of using an alias like `npm i`.
- Root cause: tool or permission (the brief's "`npm *` allowed" conflicts with the project-level `ask` rule; nobody checked the plan against settings.json)
- How it was fixed: not fixed in-run. A human runs `npm install` once to create `package-lock.json` and creates `.env.example` from the report. The next round uses `npm ci` (not in `ask`).
- Proposed system fix: the coordinator checks briefs against `.claude/settings.json` deny/ask rules; for dependency tickets, pre-approve one `npm install` run or have a human generate the lockfile; exempt `.env.example` from the `Read(./.env.*)` deny.
- Status: open

## L-005 (2026-11-30) · T-002 · coordinator
- What went wrong: my build brief told the implementer that `npm *` was allowed. The project permission settings put `npm install` under `ask` and `Read(./.env.*)` under `deny`, and both win over run-agent.sh `--allowedTools` in `dontAsk` mode. The build ran with no install, so it was blocked ($1.32).
- Root cause: tool or permission. The project settings and the run-agent.sh allowlist were never checked against each other, and the plan-only run didn't try an install.
- How it was fixed: escalated to Andrei (the settings are his). (L-004 is the implementer's entry for the same event, on the T-002 branch.)
- Proposed system fix: one source of truth for headless permissions. Give plan-only runs a dry permission probe so blockers show up before the build round.
- Status: open

## L-006 (2026-11-30) · T-002 · coordinator
- What went wrong: run-agent.sh derives fixed file names from round and role, so a plan-only run and a build run in the same round overwrite each other's brief and JSON.
- Root cause: other (script design)
- How it was fixed: ran plan runs under the standard name, then renamed the outputs to `r1-<role>-plan.*`.
- Proposed system fix: add an optional mode suffix argument to run-agent.sh.
- Status: open

## L-007 (2026-11-30) · T-002 · coordinator
- What went wrong: the protect-paths hook blocked a board update because its text mentioned the settings file name (same pattern as L-003).
- Root cause: tool or permission
- How it was fixed: used Edit instead of a Bash heredoc.
- Proposed system fix: see L-003.
- Status: open

## L-008 (2026-11-30) · T-002 · implementer
- What went wrong: round 1 code imported `defaultServerConditions` from `vitest/config`, which does not export it in Vitest 5.1.2. All three Vitest configs failed typecheck on the first real run. Round 1 also guessed the MCP SDK zero-tools behavior instead of reading the installed source.
- Root cause: wrong assumption. The code was written from memory of the API without installed packages to check against.
- How it was fixed: import `defaultServerConditions` from `vite` (8.4.0, now an explicit root devDependency) and read `McpServer`'s constructor in SDK 1.32.2, which installs `tools/list` when `capabilities.tools` is declared (branch a).
- Proposed system fix: when a build round can't install, don't write code against unverified APIs; or let the plan round install deps so APIs can be checked in `node_modules`.
- Status: fixed
## L-009 (2026-11-30) · T-002 · coordinator
- What went wrong: the round 2 tester was blocked ($0.10) because every Bash call was a compound command (pipes to tail/cat/grep, `;`, echo). The run-agent.sh allowlist only matches simple `npm`/`scripts`/`git status|diff|log|show` commands. The implementer hit the same denials but recovered; the tester stopped.
- Root cause: missing context (briefs didn't state the command rules)
- How it was fixed: re-ran the tester with a "How to run commands" section (one simple command per call; Read/Glob/Grep for inspection; `git status --ignored` instead of check-ignore).
- Proposed system fix: put the command rules in briefs/_TEMPLATE.md and the tester/implementer agent definitions; consider allowing `Bash(git check-ignore*)` and `Bash(git rm *)` for implementer/tester.
- Status: open

## L-010 (2026-11-30) · settings · coordinator
- What went wrong: with Andrei's authorisation I edited the project permission settings in a git worktree outside the project directory. The protect-paths hook didn't fire for Edit/Write there, because it only checks paths under `$CLAUDE_PROJECT_DIR`. Any worktree created outside the project bypasses the guard.
- Root cause: tool or permission (hook scope)
- How it was fixed: disclosed in PR #9; nothing else written outside the project.
- Proposed system fix: hook: resolve the target with `git -C <dir> rev-parse --show-toplevel` and match protected paths relative to that worktree root.
- Status: open

## L-011 (2026-12-06) · T-003 · implementer
- What went wrong: the real-Postgres test first read `db.execute<{ table_name }>()` rows, which failed typecheck: with the driver-neutral `Db` type (`PgDatabase<PgQueryResultHKT, schema>`), `execute()` returns `unknown`. I only caught it in `scripts/verify.sh`, because the test is skipped at runtime and I had run typecheck before writing it. Also, `npx drizzle-kit generate --custom ...` from the repo root fails (no config there); it must run in the workspace (`npm run db:generate -w packages/core -- --custom --name x`).
- Root cause: wrong assumption (driver-neutral Drizzle type loses the driver's result shape)
- How it was fixed: the test asserts each table through typed `db.select().from(table)` instead of raw `execute()` rows.
- Proposed system fix: none for the code. Note for T-004/T-007: use the query builder on `Db`, or narrow to the driver handle for raw SQL results. Briefs should call drizzle-kit via the workspace script.
- Status: fixed

## L-012 (2026-12-06) · T-004 · implementer
- What went wrong: I split the PGlite-backed tests into 4 files (plus a fixture whose DB sanity test registered in every importer). The ticket filter (`-- actions policy`) passed, but the full suite failed: the existing `createTestDb` check (cold call < 3 s, `testing/ontology.testdb.test.ts`) measured 3.4–4.0 s, because every test file pays its own PGlite cold migration in parallel. Baseline + 2 DB files passed; + 3 failed.
- Root cause: wrong assumption (test files are free; each one is a parallel cold migration that the timing check feels)
- How it was fixed: one DB-backed action test file (`actions.golden.test.ts`) plus `policy.test.ts`. Payload builders moved to pure `payloads.ts`, so `actions.events.test.ts` and `actions.rules.test.ts` are DB-free. The fixture's own test is DB-free. No test was weakened.
- Proposed system fix: test: measure the cold call in isolation or share one migrated template across files (vitest `globalSetup` writing a PGlite dump), owned by a test-infra ticket. Until then, briefs should say "add at most one PGlite test file per ticket", and the coordinator should expect T-005/T-007 merges to push this check over again.
- Round 2 fix (T-004): the round 1 suite still failed 2/3 runs under load. `packages/core/vitest.config.ts` now has two Vitest projects: `core` (every `src/**/*.test.ts` except timing files, parallel, `groupOrder: 0`) and `timing` (`ontology.testdb.test.ts` alone, `groupOrder: 1`, no file parallelism). The measurement runs after the rest finishes, without contention. The timing assertions are unchanged. New test files join `core` automatically, so the "one PGlite file per ticket" limit is lifted. Rule: a test that measures wall-clock time goes in `TIMING_FILES` and nowhere else.
- Status: fixed
