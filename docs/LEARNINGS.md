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
- Status: system fix shipped in T-017 (2026-12-07). A Vitest `globalSetup` migrates once per run and `createTestDb()` loads the snapshot. Isolated cold call 540 → ~135 ms. See `reports/T-017-impl.md`. The `timing` project split stays.
## L-013 (2026-12-06) · T-005 · implementer
- What went wrong: two test mistakes, both caught by running the tests. (1) A file-level `afterEach(close)` also ran after a `describe` that had no DB setup, so it closed an already-closed PGlite ("PGlite is closed"). (2) A logging test registered its observer middleware *after* `requireAuth`, so it never ran on the `401` short-circuit. Also, `prettier --write` needed two passes on one file before `--check` passed.
- Root cause: model error (Hono runs middleware in registration order; a handler that returns without `next()` skips everything registered later)
- How it was fixed: moved the pure passcode test into its own file; the observer wraps the app from outside (`outer.use(...)` then `outer.route('/', app)`), like T-008's request logger will.
- Proposed system fix: none. Note for T-008: mount the request logger *before* `csrfGuard`/`requireAuth` and read `authFailure` / `clientIpAnomaly` after `await next()`.
- Status: fixed

## L-014 (2026-12-06) · T-005 · implementer
- What went wrong: adding one test file that boots a fresh PGlite made an unrelated test (`auth.tester.test.ts`, first test) time out at vitest's 5 s default. That test passed alone. Also, round 1 left a stale `dist/auth/test-fixture.js`; `tsc` never cleans `dist/`, so a new build exclude doesn't remove old output.
- Root cause: tool behavior. Each test file builds its own migrated PGlite template (~5 s under parallel load), so the first test in each file was already near the limit, and more parallel boots push it over.
- How it was fixed: `testTimeout: 30_000` in `apps/api/vitest.config.ts` (no assertions changed). I checked the exclude with `tsc --listFilesOnly`, not by looking at `dist/`.
- Proposed system fix: if more PGlite test files are added, share one migrated template per worker (vitest `globalSetup`, or a cached dump) instead of raising timeouts again. Consider `rm -rf dist` (or `tsc --build --clean`) before `build` in `verify.sh`.
- Status: fixed. System fix shipped in T-017 (2026-12-07): shared migrated snapshot + `maxWorkers: '50%'`; `apps/api` `testTimeout: 30_000` removed. The `dist` cleanup idea is still open.

## L-015 (2026-12-06) · T-005 · implementer
- What went wrong: for the rate-limit race fix (reserve the attempt before the first await) I first drafted a test asserting that 12 *parallel correct* sign-ins all get `204`. With reservations that can't hold: in-flight attempts count, so requests 11 and 12 get `429` until the earlier ones release. I caught it while re-reading, before running it, and replaced it with a sequential "successes release their reservation" test plus a `release` unit test. Separately, `scripts/verify.sh` failed once on an unrelated `packages/core` timing assertion (cold PGlite 3.4 s > 3 s) and passed on the re-run.
- Root cause: model error (I kept the old "only failures count" mental model after changing the design to "every attempt counts until released")
- How it was fixed: test rewritten. Documented that concurrent in-flight sign-ins from one IP share the 10-slot budget.
- Proposed system fix: the `createTestDb` cold-start bound (`< 3 s`) is flaky under load; T-003's owner could widen it or measure warm only.
- Status: fixed

## L-016 (2026-12-06) · T-006 · implementer
- What went wrong: `npm test -w packages/core -- seed` passed (10/10), but the same file's first test timed out at vitest's 5 s default inside `scripts/verify.sh` (5.4 s): PGlite template cold start + 18 seed actions, with 14 other DB files booting in parallel. Same class as L-014, which raised the timeout only in `apps/api`, not `packages/core`.
- Root cause: wrong assumption (a filtered run is representative of the full parallel suite)
- How it was fixed: `beforeAll` warms the migrated template once, and the seed `describe` blocks take `{ timeout: 30_000 }`. No assertion changed.
- Proposed system fix: give `packages/core/vitest.config.ts` the same `testTimeout: 30_000` as `apps/api` (test-infra owner), or the shared-template `globalSetup` from L-014. Implementers should run the full `verify.sh` before trusting a filtered pass.
- Status: fixed. System fix shipped in T-017 (2026-12-07): the seed test's `{ timeout: 30_000 }` and warm-up `beforeAll` are removed; it passes at the 5 s default, including with both suites running concurrently.

## L-017 (2026-12-06) · T-007 · implementer
- What went wrong: the first `scripts/verify.sh` failed lint with 4 errors in code that already typechecked and passed tests: a `kind !== 'agent'` guard after narrowing (`no-unnecessary-condition`), a number in a template literal (`restrict-template-expressions`), and a generic used once (`no-unnecessary-type-parameters`).
- Root cause: model error (ran only the ticket's vitest filter while building; the strict type-aware ESLint rules weren't checked until the end).
- How it was fixed: removed the redundant guard (DB check constraint already limits `kind`), `String(n)` in the template, `unknown` + cast at call sites. No rule disabled.
- Proposed system fix: implementers run `npm run lint` alongside the ticket's test filter after the first file lands, not only at the end.
- Status: fixed

## L-018 (2026-12-07) · T-017 · implementer
- What went wrong: (1) The shared PGlite snapshot alone did not make the suites stable under agent load. With core and api started together, the first test in every file still took 7–10 s (default worker count, i.e. two suites × one worker per core, all booting PGlite/drizzle at once). Migration had not been the whole cost. (2) The first `verify.sh` failed typecheck: the `ProvidedContext` augmentation lived in `global-setup.ts`, which `apps/api`'s tsconfig never includes, and `process.env.X` violated `noPropertyAccessFromIndexSignature`.
- Root cause: wrong assumption (that per-file migration was the only contention cost) + model error (put a type augmentation in a file only referenced by a config string)
- How it was fixed: measured with `bash tests/stress-suites.sh --reporter=verbose --testTimeout=60000`, then set `maxWorkers: '50%'` in both configs (slowest stressed test 10 s → 2.6 s; solo suites also got faster). The augmentation moved into `test-db.ts`, which every consumer imports. One timeout kept with a measured reason (api `db.test.ts` real startup path, 5.08 s under stress).
- Proposed system fix: test: when a suite is flaky under load, run `tests/stress-suites.sh` in measurement mode before changing timeouts; tune worker count before raising timeouts.
- Status: fixed

## L-019 (2026-12-07) · T-008 · implementer
- What went wrong: the request-log test built its step list as `[app.request(...), status]` tuples, so all eight requests started at once and the log lines arrived out of order (the test failed on line order, not on the code).
- Root cause: model error (an array of promises is already running; order-sensitive assertions need thunks).
- How it was fixed: steps became `() => Promise<Response>` thunks awaited one by one. No assertion weakened.
- Proposed system fix: test: when a test asserts on side-effect order (logs, events), build requests as thunks and await them sequentially.
- Status: fixed

## L-020 (2026-12-07) · T-010 · implementer
- What went wrong: the e2e passed in Playwright, but the first `scripts/verify.sh` failed typecheck. `page.evaluate(() => document...)` doesn't compile under the root `tsconfig.json` (e2e files get `types: ["node"]`, no DOM lib). Lint then flagged `FormEvent` (deprecated in the installed React 19 types; use `SubmitEvent`) and two test-typing issues.
- Root cause: wrong assumption (Playwright runs specs without typechecking, so a green e2e says nothing about `tsc`) + model error (lint run late again, as in L-017).
- How it was fixed: `page.evaluate` gets string expressions for in-page code. `SubmitEvent<HTMLFormElement>`. A typed `vi.fn<...>()` and a `typeof body === 'string'` check in the test. No rule disabled, no assertion weakened.
- Proposed system fix: test: e2e helpers that run in the page should use string expressions or a small typed helper; implementers run `npm run typecheck && npm run lint` right after the first e2e passes.
## L-021 (2026-12-07) · T-009 · implementer
- What went wrong: the first `verify.sh` failed typecheck. A small generic `meta(d)` helper that copied `{ description, inputSchema, outputSchema }` into `registerTool` widened the schemas to `object`/`unknown`, so the SDK lost its Zod inference (`args` became implicit `any`). Vitest passed anyway because it does not typecheck.
- Root cause: model error (a convenience generic erased the exact schema types the SDK's overloads infer from).
- How it was fixed: each `registerTool` call now passes its tool's schemas directly; typecheck and lint pass. No test changed.
- Proposed system fix: process: run `npm run typecheck -w <workspace>` before the first `verify.sh`, since green vitest says nothing about types; with the MCP SDK, pass schema objects straight into `registerTool`.
- Status: fixed
## L-022 (2026-12-07) · T-010 · coordinator
- What went wrong: PR #25 was reported "ready to merge" while GitHub CI was red. The e2e test "sign-in works with the keyboard only" failed on the Linux runner and passed on macOS. It pressed Enter on a focused native `<select>` to submit the form. macOS Chromium submits the form; Linux Chromium does not.
- Root cause: process error (the coordinator gated on local `scripts/verify.sh` only and never read the PR's CI result) plus a platform-dependent test step.
- How it was fixed: the test now tabs from the select to the "Sign in" button, asserts the button has focus, then presses Enter. That's also a truer keyboard-only path. No assertion removed.
- Proposed system fix: process: the coordinator checks `gh pr checks <n>` is green before marking a PR ready to merge. Test: e2e keyboard steps submit through the button or a text input, never Enter on a `<select>`.
- Status: fixed
## L-025 (2026-12-07) · T-014 · implementer
- What went wrong: the one allowed smoke run (AQ-01 ×1) graded the judge as FAIL "judge unusable: MCP server company-graph: absent". The shared transcript collector treated a missing `company-graph` server as an error, but the judge runs with no MCP server by design. The agent answer itself passed tool and fact checks.
- Root cause: model error (one helper reused for two SDK calls with different expectations; the fake-stream unit tests only covered the agent shape).
- How it was fixed: `collectTranscript(..., { requireMcp })`; the judge passes `false`. New unit test for the judge-shaped stream. Smoke not re-run (brief allows one run), so the live judge path is unverified until the next scheduled run.
- Proposed system fix: test: when one helper serves several SDK calls, add a fake-stream test per call shape before the paid smoke run.
- Status: fixed (live re-check pending)

## L-023 (2026-12-07) · T-011 · implementer
- What went wrong: the first board e2e run failed: the test expected 14 items on the Harbor board; C-07 has 12 (3 + 3 + 4 + 2). Then the first `scripts/verify.sh` failed Prettier on the three new files.
- Root cause: model error (counted the seed from memory instead of summing the C-07 table) + formatting not run before the gate (as in L-017/L-020).
- How it was fixed: the expectation now sums the C-07 table in a comment (12); `npx prettier --write` on the new files. No assertion weakened; the product code was right.
- Proposed system fix: derive fixture counts in tests from the spec table, written next to the number; run `npx prettier --write <new files>` before the first `verify.sh`.
- Status: fixed

## L-024 (2026-12-07) · T-011 · implementer
- What went wrong: in round 2, the new malformed-deep-link e2e step used `page.goto('/projects/%E0%A4%A')` and timed out. The static preview server rejected the URL, so the SPA never loaded.
- Root cause: model error. I assumed every `/projects/*` URL reaches the SPA, so the test exercised the server instead of the client code under test.
- How it was fixed: the step now drives the path inside the app with `history.pushState` and a `popstate` event. It still asserts "Project not found", and no assertion was weakened.
- Proposed system fix: when an e2e test targets client-side URL parsing, drive it in-app. Test server-side URL handling separately, in the ticket that owns the host.
- Status: fixed

## L-026 (2026-12-07) · T-012 · implementer
- What went wrong: (1) the first editing e2e expected 5 Move buttons in Kenji's row; C-07 gives him 4. (2) After an inline rename saved, focus did not return to "Rename": `queueMicrotask(focus)` ran before React rendered the button again (it worked for Escape, a synchronous event, but not after an `await`).
- Root cause: model error. (1) Counted from memory again, as in L-023. (2) Assumed a microtask runs after React's re-render inside an async handler.
- How it was fixed: (1) the expectation sums the C-07 row in a comment (2 done + 1 now + 1 next). (2) A `refocus` ref plus an effect that focuses the button once it is mounted. No assertion weakened.
- Proposed system fix: for focus after state changes, use a ref + effect, never a timer or microtask. Derive seed counts from the C-07 table in a comment.
- Status: fixed

## L-028 (2026-12-07) · T-015 · implementer
- What went wrong: (1) the round-1 plan named `@hono/node-server/vercel` as the adapter; installed 2.1.11 has no such export (and `hono/vercel` is deprecated). (2) The new 20-char passcode rule broke an existing strict-mode fixture (`harbour-light-demo`, 18 chars), and the new host guard pre-empted a `seed.test.ts` case that used a remote fictional URL.
- Root cause: wrong assumption (platform API from memory) + not grepping fixtures before tightening a validation rule.
- How it was fixed: `api/index.ts` exports web-standard method handlers (no adapter). The fixture passcode was lengthened, and the seed test now sets `DEMO_RESET_CONFIRM_HOST` so it still tests the foreign-data refusal. No assertion weakened.
- Proposed system fix: process: plans check adapter exports in `node_modules` before naming them; when tightening a validation, grep every fixture of that variable first.
- Status: fixed

## L-029 (2026-12-08) · T-015 · coordinator
- What happened: #35 and #36 both appended to the same `include` array in `tsconfig.json`. Resolving the conflict in GitHub's web editor kept both lines, which produced invalid JSON, and CI failed at typecheck.
- Fix: one commit on top of the web merge that combines the two lines into one list, without rewriting history. I had already checked the combined branches locally before merging.
- Rule: when two PRs in a wave touch the same config line, merge both into a temporary worktree and run `verify.sh` before calling them ready. Give Andrei the merge order, and push the conflict fix myself rather than leaving it to the web editor.
