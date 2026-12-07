# T-013 review report (round 1, mode: code)

- Agent: reviewer (fresh context: read only the ticket, spec sections and the diff) · Date: 2026-12-07
- Verdict: NO BLOCKERS (APPROVE)

## Findings
| # | Severity (blocker / major / minor) | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | major | tests/golden/runner.ts:27, 33-38 | `listCases` silently drops any file that doesn't match `GC-NN-*.md`. A misnamed golden case (`GC-15.md`, `GC-15_x.md`, `gc-15-x.md`, `GC-1-x.md`) would get no gate and no warning. The `notes.txt` fixture shows that unmatched files are dropped silently. All 14 current files match, so nothing is broken today. | Have `listCases` also return the entries it skipped. Allow dotfiles (`.gitkeep`). In `main`, print `not a golden case file: <name>` and return 1 for any skipped `*.md` or `GC*` entry. Add a fixture `golden/GC-98.md` and a self-test that checks for exit 1 and that line. |
| 2 | minor | tests/golden/runner.ts:42, 46 | The token match is only bounded on the right (`(?![0-9])`). `XGC-01` or `foo-GC-01` would still count. Not exploitable in practice, but "whole token" is only half true. | Prefix both patterns with `(?<![A-Za-z0-9])` and add one assertion to the token self-test. |
| 3 | minor (follow-up) | apps/api/src/db.ts:31 (not in diff) | AC1 says "clock-frozen". Vitest golden suites inject `DEMO_NOW`, but the Playwright API seeds with `new Date()`. See Clock below. | Follow-up ticket: have the local-dev boot read an optional `CG_DEMO_NOW` env var for both `seedDemo({ now })` and the app clock, and set it in `playwright.config.ts` webServer env. |
| 4 | minor | tests/golden/runner.ts:197-201 | The golden step reruns every `chromium` spec because `--grep` doesn't filter dependency projects (about 18 s). That's acceptable now. | No change. If the step grows past about 60 s, have `test:e2e` and `test` write JSON in verify.sh and judge them with the existing `--from-reports` instead of rerunning. |

## Checks against the brief
1. **The gate can't pass by accident**
   - **Token:** case ids are always two digits (`CASE_FILE`, `CASE_ID`). The `(?![0-9])` lookahead stops GC-01 from matching GC-010 or GC-014. The self-test covers this at runner.test.ts:58-65. See finding 2 for the left edge.
   - **Empty or missing JSON:** in a live run, a missing or unparseable file becomes `no JSON report written`, which is a run error, so the run fails (runner.ts:164-170). `{}` gives zero results, so every case reports "has no test" and the run fails. `--from-reports` on an empty dir also reports "has no test" for every case. Corrupt JSON there throws, so the exit code is non-zero.
   - **Crash:** a non-zero or null exit status (crash, signal, spawn failure) always adds `exited with …`, whatever the JSON says (runner.ts:191, 203). A Vitest file that failed to load is also caught (runner.ts:63-65), and so are Playwright top-level `errors` (runner.ts:104).
   - **Skipped tests:** only `passed`, `expected` and `flaky` count as passing. Everything else counts as skipped, and skipped-only gives "has no test". The `reports-none` fixture covers this. Any failed tagged test fails the case even when another one passed (`reports-fail`).
   - **Misnamed golden file:** not handled loudly. This is finding 1 (major, not blocking).
2. **Exit codes:** `run.ts` sets `process.exitCode` from `main`, and uncaught throws exit 1. `verify.sh` has `set -euo pipefail` (line 5), so a failing `npm run test:golden` stops it before `verify: OK`.
3. **Read-only:** the golden dir is only passed to `readdirSync`. Reports go to `mkdtempSync(os.tmpdir()/cg-golden-*)`, which is outside the repo and removed in `finally`. Nothing in the repo needs a git-ignore. The tester saw an empty `git status` after the runs.
4. **Scope:**
   - `git diff main -- '*.test.ts' '*.spec.ts'` shows one changed line in an existing test: a describe title in `packages/core/src/seed/seed.test.ts:414` gains `GC-14`. No assertion changed.
   - No product code changed. The diff touches only `tests/golden/**`, `package.json`, `tsconfig.json`, `verify.sh`, the ticket Plan and reports.
   - The root `test` script now also runs the 7 fast fixture self-tests, with no database or browser. That's fine and keeps the gate's own logic under `verify.sh`.
5. **Clock:** this meets the AC's intent (deterministic results), with a follow-up. Vitest golden tests are frozen at `DEMO_NOW`. Playwright seeds fresh on every run, with fixed relative offsets (1 h, 1 d, 5 d against a 3-day stale threshold). The UI renders relative to the server's `generatedAt`, and durations are used rather than dates, so results don't depend on the date, midnight or DST. The remaining risk is a run that takes longer than the "just now" window. It's real but small, and 4 runs showed no flake. This doesn't block. The smallest fix is finding 3.
6. **Cost:** the 18 s are acceptable. It's under 10% of a full verify, and `--no-deps` would break the T-012 editing isolation. Rerunning is simpler than plumbing reports through verify for now, and `--from-reports` already exists as the cheaper option.

## Checks
- [x] Matches the ticket's acceptance criteria and contracts (AC1 clock: meets intent, follow-up in finding 3)
- [x] Plan vs. what was built: differences explained ("≥1 passing, none failing" instead of "one test per file" is stricter, and the report says so)
- [x] No out-of-scope changes
- [x] No weakened or deleted tests
- [x] Error, empty and permission states handled (empty or missing report, crash and skipped-only are covered; misnamed golden file is finding 1)
- [x] No secrets, real names or client data (fixtures are fictional: GC-99 "fake case")

Not run by me: `scripts/verify.sh`. I relied on the tester's evidence (verify OK, golden 14/14, ×3) and on my reading of the code.

## Cost
- see ledger
