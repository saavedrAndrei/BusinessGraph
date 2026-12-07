# T-013 implementation report (round 1)

- Agent: implementer · Branch: t013-golden-runner · Date: 2026-12-07
- Status: done

## Plan
Written into the ticket before code. No change during build.
- Convention: a **golden test** is any Vitest or Playwright test whose full name (describe chain + title) contains `GC-NN` as a token (`GC-04` matches, `GC-040` does not).
- `tests/golden/run.ts` → `runner.ts`: list `GC-NN-*.md` in the golden dir (read only); run `vitest run -t <regex> --reporter=json` in packages/core, apps/api, apps/mcp, then one `playwright test --grep <regex> --reporter=dot,json`; decide each case from the JSON reports.
- Self-tests in `tests/golden/runner.test.ts` against fixtures with a fake `GC-99`.
- `verify.sh` runs `npm run test:golden` after e2e.

## Done
- `npm run test:golden [-- GC-NN …]`. Options: `--golden-dir <dir>` or `CG_GOLDEN_DIR` (default `evals/golden`), and `--from-reports <dir>` (judge existing Vitest/Playwright JSON reports without running anything).
- Verdict per case, taken from the JSON reports (exit codes are checked as well):
  - any matching test `failed` (Playwright `unexpected`) → `GC-NN failed: [source] full name`
  - no matching test **passed** (none found, or only skipped) → `GC-NN has no test`
  - otherwise → `GC-NN pass (source n, …)`
  - a file that fails to load, a Playwright global error, a missing JSON report or a non-zero exit → `run error in <source>: …`
  - The last line is `golden: OK (n cases)` or `golden: FAILED`. The exit code is 0, 1 (failed) or 2 (bad argument or unknown case).
- The golden dir is only listed (`readdirSync`). The runner never opens or writes files in it. The protected-paths check in `verify.sh` is unchanged.
- The runner writes its JSON reports to a temp dir under `os.tmpdir()` and deletes it afterwards.
- `npm test` also runs the runner's self-tests (`vitest run --config tests/golden/vitest.config.ts`).
- One title rename, with no assertion change: `describe('runDemoReset (npm run demo:reset)')` → `describe('GC-14 runDemoReset (npm run demo:reset)')`. This puts the GC-14 "script" part (the `demo:reset` entry point, including the refusal without `DEMO_MODE`) under the convention.

## Files
- new `tests/golden/runner.ts`: logic (listing, JSON parsers, `evaluate`, `main`)
- new `tests/golden/run.ts`: CLI entry
- new `tests/golden/runner.test.ts`: 7 self-tests
- new `tests/golden/vitest.config.ts`
- new `tests/golden/fixtures/`: `golden/GC-99-fake-case.md`, `golden/notes.txt`, `reports-none/`, `reports-fail/`, `reports-pass/`
- `package.json`: `test:golden`; `test` also runs the self-tests
- `tsconfig.json`: include `tests/golden/**/*.ts` (needed for typecheck and type-aware lint)
- `scripts/verify.sh`: golden step after e2e, prints the step's wall time
- `packages/core/src/seed/seed.test.ts`: one describe title
- `tickets/T-013-golden-runner.md`: Plan section

## Interfaces created or changed
- `npm run test:golden [-- GC-NN …] [--golden-dir d] [--from-reports d]`, env `CG_GOLDEN_DIR`.

## GC→test mapping
Tests that passed in the full run (`source count`), and the level each case's "How to run" line asks for.

| Case | Asked for | Vitest (core / api / mcp) | Playwright |
|---|---|---|---|
| GC-01 | Playwright (+ core) | core `queries.test.ts` GC-01 | `board.spec.ts` GC-01 |
| GC-02 | Playwright | core GC-02 | `board.spec.ts` GC-02 |
| GC-03 | Playwright | core GC-03 | `board.spec.ts` GC-03 |
| GC-04 | Playwright + event log | core `GC-04 at core level` (events) + `seed.test.ts` "GC-04-like change" | `editing.spec.ts` GC-04 |
| GC-05 | API | core `actions.golden` + api `routes.actions` GC-05 (HTTP) | — |
| GC-06 | API + Playwright | core + api GC-06 (HTTP) | `editing.spec.ts` GC-06 |
| GC-07 | API | core + api GC-07 (HTTP) | — |
| GC-08 | Playwright | core GC-08 | `board.spec.ts` GC-08 |
| GC-09 | API + MCP | api GC-09 (HTTP) · mcp `tools.test.ts` GC-09 ×2 | — |
| GC-10 | API + MCP | core GC-10 · api GC-10 (HTTP) · mcp GC-10 ×3 | — |
| GC-11 | API + MCP | mcp GC-11 (in-process MCP vs real API board) | — |
| GC-12 | Playwright + MCP | core `addInjectionProbe (GC-12 setup)` ×2 · mcp `injection.test.ts` ×2 | `board.spec.ts` GC-12 UI |
| GC-13 | Playwright + API | api `auth.gc13` + `routes.reads` GC-13 | `signin.spec.ts` GC-13 UI |
| GC-14 | script + API | core `resetDemo (GC-14, core level)` + `GC-14 runDemoReset` (5) | — |

Every level asked for is covered. One caveat: GC-14's "API-level" part reads the reset DB through core queries, not over HTTP.

## Freshly seeded, clock-frozen
- **Vitest:** each golden suite seeds C-07 into a fresh PGlite (`createTestDb()` loads the migrated snapshot) with the clock injected at `DEMO_NOW`: `apps/api/src/test-support/seeded-app.ts` passes `now: () => DEMO_NOW`, and the mcp helper and core tests use the same constant. The real-Postgres tests skip without `TEST_DATABASE_URL`, and the runner never counts skipped tests.
- **Playwright:** the golden step starts a **new** Playwright run with `reuseExistingServer: false` for the API, so every run gets a freshly seeded in-memory API. **The clock is not frozen there.** The local-dev boot seeds with `seedDemo(db, { now: new Date() })` (`apps/api/src/db.ts:31`), and the API's clock is the wall clock. The UI derives relative times from the server's `generatedAt` (`apps/web/src/time.ts`), so the "−5 d" or "Stale" text depends only on seed-relative offsets. The e2e GC tests are therefore stable in practice, but strictly they depend on the wall clock. I didn't change product code. A frozen-clock env var for the local-dev boot would be a small follow-up ticket if wanted.

## Deviations from spec
- None for SPEC §6. Note on the ticket wording "one test per golden file": the runner requires **at least one** passing tagged test and no failing ones. Most cases have several, which is stricter, not looser.

## Self-verification
| Check | Command | Result |
|---|---|---|
| Runner self-tests | `npx vitest run --config tests/golden/vitest.config.ts` | 7/7 passed: no-test (skipped-only and wrong token `GC-990`), failing test, pass via Vitest+Playwright, CG_GOLDEN_DIR, unknown case/arg exit 2, load error → run error, token matching |
| Golden, all | `npm run test:golden` | 14/14 pass, `golden: OK (14 cases)` |
| Golden, one | `npm run test:golden -- GC-04` | `GC-04 pass (vitest:packages/core 2, playwright 1)`, `golden: OK (1 cases)`; api/mcp ran 0 tests (all skipped) |
| verify.sh | `scripts/verify.sh` | `verify: OK`. typecheck, lint (eslint + prettier), test (core 148 ✓/2 skip, api 98/1, mcp 39/2, web 29, eval-agent 49, golden self-tests 7), build and e2e 41/41 passed, then golden 14/14. **Golden step wall time: 18 s** (`golden step: 18 s`) |

The golden step takes 18 s, well under the ~90 s threshold, so I kept the simple re-run design. If it grows, `--from-reports` already supports the cheaper option: have `npm test`/`test:e2e` write JSON reports in verify.sh and judge them with no second run.

## Open issues
- **Playwright `--grep` does not filter dependency projects.** `editing` depends on `chromium`, so the golden Playwright run executes every chromium-project spec (26) plus the tagged `editing` tests. That's 27–28 tests at about 8–10 s. This is harmless, and it's why GC-04 alone still runs the read-only board specs. `--no-deps` would make it faster but would run editing alongside the board reads, which breaks the T-012 isolation, so I didn't use it.
- The Playwright clock isn't frozen (see above). It is reported here, not changed.

## Mistakes and fixes
- None worth logging. No L-027 entry.

## Cost
- see ledger

## Round 2 (review fixes from `reports/T-013-review.md`)
### Plan
- `tests/golden/runner.ts`: add `unrecognisedFiles(dir)`, which lists any `.md` (case-insensitive extension) that doesn't match `GC-NN-*.md`. `main` checks it before listing cases, logs `golden: unrecognised file <name> (expected GC-NN-<slug>.md)` for each one, then `golden: FAILED`, and exits 1. Non-`.md` files (`notes.txt`) are still ignored.
- Make token matching check both edges. `testsFor` and `casePattern` now share `(?<![A-Za-z0-9])` … `(?![0-9])`, so `XGC-01` and `GC-010` don't match GC-01. Vitest `-t` and Playwright `--grep` both use JS RegExp, so the lookbehind works in the run filter as well.
- Tests first: a new fixture dir `tests/golden/fixtures/golden-misnamed/` holds `GC-99-fake-case.md`, `GC-15.md`, `gc-03-x.md` and `GC-3-x.md`, plus two self-tests.

### Done
- **Major fixed:** misnamed golden `.md` files now fail the run. The self-test "fails the run on a misnamed .md in the golden dir and names each file" checks exit code 1 and the exact lines logged for all three bad names.
- **Minor fixed:** the left edge is checked too. The self-test "checks both edges of the token" covers `testsFor` and `casePattern`.
- Playwright clock left unchanged, as the brief asked.

### Self-verification (round 2)
- `npx vitest run --config tests/golden/vitest.config.ts` → 9/9 passed (7 earlier + 2 new).
- `npm run test:golden` → `golden: OK (14 cases)`, 14/14 pass.
- `scripts/verify.sh` → `verify: OK` (typecheck, lint/prettier, all workspace tests, golden self-tests 9/9, build, e2e 41/41, golden 14/14).
