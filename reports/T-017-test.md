# T-017 test report (round 1)

- Agent: tester · Branch tested: t017-shared-test-db-template · Commit: see git log · Date: 2026-12-07
- Verdict: **PASS** (one housekeeping note below)

## Acceptance criteria
| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | globalSetup migrates once, `createTestDb()` loads snapshot, API/isolation unchanged | PASS | Read `global-setup.ts` (`dumpDataDir('none')` → mkdtemp tar → `provide`) and `test-db.ts` (`loadDataDir` from `inject`, one template per file, `clone()` per call; signature unchanged). Isolation: existing `ontology.testdb.test.ts` passes in every core run; I added `test-db.fallback.test.ts` (two `createTestDb()` in one file share no data, both migrated) and it passes under the snapshot config (core runs 20 files / 149 tests) and under a config with **no globalSetup** (`npx vitest run --root packages/core --config vitest.nosnapshot.config.ts` → 1 passed, 0.88 s), i.e. the fallback migrates and works. |
| 2 | Seeded snapshot or documented skip | PASS | Skipped with a reason in the impl report: the only `seedDemo` test caller is `seed.test.ts`, which tests seeding itself. Acceptable under "document why and skip". |
| 3 | Timeouts removed or justified; no assertion weakened; T-003 timing test passes in `timing` project | PASS | `git diff main -w -- db.test.ts seed.test.ts`: only removals of `SLOW`/warm-up `beforeAll`, and the kept `{ timeout: 15_000 }` on the startup-path test (reason written above it: real startup, snapshot can't apply, 5.08 s measured under load). Assertions identical (the rest of the db.test diff is re-indentation). `apps/api` `testTimeout` removed. `ontology.testdb.test.ts` is in the `timing` project and passed in all runs; vitest.config thresholds untouched. |
| 4 | Stability | PASS | core ×3: 3/3 (8.02, 8.29, 8.32 s). api ×3: 3/3 (4.90, 4.80, 4.55 s). stress ×2: 2/2 (both suites exit 0 each time). Brief asked 3/3/2; the ticket's 5×/3× were run by the implementer (5/5, 5/5, 3/3 reported) and not repeated. |
| 5 | Before/after measurement | PASS | Impl report table (before 10.6–12.5 s core, 7.0–7.1 s api; after 7.2–7.7 s, 4.6–5.5 s). My reruns (after): core 8.0–8.3 s (slightly above their 7.2–7.7, with my 20th test file and machine noise), api 4.55–4.9 s: consistent. I didn't re-measure "before" or per-file cold/warm times. |
| 6 | CI / fresh worktree / cleanup / no collisions | PASS (CI unverified) | Path is `mkdtemp(tmpdir()/cg-test-db-<pid>-…)`: unique per run; teardown `rm -rf`. After my stress runs `find` count printed 0 leftover `cg-test-db-*` dirs in `$TMPDIR` both times, and a Glob of the temp dir found none after all runs. Fresh worktree: `npm test` works with no prior state. GitHub Actions can't be run here. |

## Golden cases
None named by the ticket.

## Regression
- `scripts/verify.sh` (before my additions): `verify: OK` (core 19 files/147, api 11/67, mcp 2/2, build, e2e 1 passed).

## Failures for the implementer
None.

## Note for the coordinator (housekeeping, not a product failure)
I created `packages/core/vitest.nosnapshot.config.ts` (a no-globalSetup config for the fallback check) and could not delete it in headless mode. It is **not committed**. It is not in `packages/core/tsconfig.json`'s `include`, so `eslint .` will fail on it ("not found by the project service") if it stays in the worktree. Delete it before running `scripts/verify.sh` again. The committed test `test-db.fallback.test.ts` passes without it; the config is only needed to demonstrate the fallback. The file contents: the core config minus `globalSetup`/projects, `include: ['src/testing/test-db.fallback.test.ts']`.

## Cost
- see ledger
