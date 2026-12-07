# T-017 implementation report (round 1)

- Agent: implementer · Branch: t017-shared-test-db-template · Date: 2026-12-07
- Status: done

## Plan
Written to the ticket before code edits, with one exception: before the baseline, I added a temporary, env-gated per-file timing hook to `test-db.ts` so the "before" per-file numbers could be measured. That hook is kept, opt-in via `CG_TEST_DB_TIMING_LOG`.
- Files: new `packages/core/src/testing/global-setup.ts`; `packages/core/src/testing/test-db.ts`; both vitest configs; `packages/core/src/seed/seed.test.ts`; new `tests/time-suite.sh`, `tests/stress-suites.sh`; LEARNINGS.
- Approach: measure first. `globalSetup` migrates one PGlite, `dumpDataDir('none')` into `mkdtemp(os.tmpdir()/cg-test-db-<pid>-XXXXXX)/migrated.tar`, `project.provide('cgTestDbSnapshot', path)`, and teardown `rm -rf` of the dir. Per file, `createTestDb()` builds its template with `PGlite.create({ loadDataDir })` from the injected path, then calls `clone()` per call. With no snapshot, it falls back to migrating.
- **Change during build:** measurement showed the snapshot alone wasn't enough under concurrent load, so I added `maxWorkers: '50%'` to both configs (see below).

## Measurements (same machine, macOS; other worktrees may have been active)
Commands: `bash tests/time-suite.sh <ws> N` (wall time, plus per-file template setup in ms via `CG_TEST_DB_TIMING_LOG`). Stress durations: `bash tests/stress-suites.sh --reporter=verbose --testTimeout=60000`. That is measurement mode only; the pass/fail runs below use default timeouts.

| | Before | After (snapshot + 50% workers) |
|---|---|---|
| `npm test -w packages/core` wall | 10.6–12.5 s | 7.2–7.7 s |
| `npm test -w apps/api` wall | 7.0–7.1 s | 4.6–5.5 s |
| Per-file template setup, parallel (cold) | 3.65–5.0 s | 0.21–0.55 s |
| Per-file template setup, isolated `timing` project (cold) | 537–544 ms | 125–141 ms |
| Warm `createTestDb()` (clone) | < 1 s (T-003 AC, unchanged test) | still passes in the `timing` project |
| Slowest test, both suites concurrently | 12.8 s (api `db.test` openDb); core first tests 7–10 s | 5.08 s (api `db.test` openDb); core max 2.6 s |

Intermediate result: snapshot only, default workers. Per-file setup was 0.65–3.1 s and the suites passed solo, but stress run 1 **failed**: seed test, api `db.test` and `auth.tester` hit the 5 s timeout, and in measurement mode the first tests took 7–10 s. Cause: two suites, each with one worker per core, all booting PGlite/drizzle at once. `maxWorkers: '50%'` fixed it, and it also made solo runs faster.

## Done
- `global-setup.ts`: migrates once per run (per Vitest project) and writes the snapshot to a unique `mkdtemp` dir (pid + random suffix, so parallel runs and worktrees never collide). Its path goes to workers via `provide`/`inject`. Teardown removes the dir. The stress script checks for leftover `cg-test-db-*` dirs after each run: 0 every time.
- `createTestDb()`: same signature, same isolation (one template per file, `clone()` per call; the T-003 isolation test still passes). It falls back to migrating if `inject` is unavailable or empty.
- Seeded snapshot **skipped**. The only test-side `seedDemo` caller is `seed.test.ts`, which tests seeding itself (it must run the seed). No API or golden test seeds a database today, so a seeded snapshot would have no consumer. It's easy to add later (same globalSetup, seed with a fixed `now`, a second provided path) once T-008/golden tests need it.
- Timeouts **removed**: `apps/api` `testTimeout: 30_000`; seed test `SLOW = { timeout: 30_000 }` (5 describes); seed test warm-up `beforeAll(…, 60_000)`.
- Timeout **kept (new, targeted)**: `apps/api/src/db.test.ts` "local demo dev … startup path" `{ timeout: 15_000 }`. That test runs the real product startup (fresh PGlite + all migrations + C-07 seed), so the snapshot can't apply. Measured at 5.08 s under concurrent load, over the 5 s default. The reason is written next to it. No assertion changed. The timing thresholds and the `timing` project are untouched.
- `tests/stress-suites.sh` (both suites in background, waits for both, non-zero if either fails, optional vitest args for measurement) and `tests/time-suite.sh` (N timed runs of one suite).

## Files changed
- `packages/core/src/testing/global-setup.ts` (new)
- `packages/core/src/testing/test-db.ts`
- `packages/core/vitest.config.ts` (`globalSetup`, `maxWorkers: '50%'`)
- `apps/api/vitest.config.ts` (`globalSetup`, `maxWorkers: '50%'`, `testTimeout` removed)
- `packages/core/src/seed/seed.test.ts` (timeouts and warm-up removed)
- `apps/api/src/db.test.ts` (targeted timeout with measured reason; prettier re-indented the test body)
- `tests/stress-suites.sh`, `tests/time-suite.sh` (new)
- `tickets/T-017-shared-test-db-template.md` (Plan), `docs/LEARNINGS.md` (L-012/L-014/L-016 status, new L-018), this report

## Interfaces created or changed
- `createTestDb()` unchanged. New Vitest provided key `cgTestDbSnapshot: string` (typed via the `ProvidedContext` augmentation in `test-db.ts`). Any new workspace using `createTestDb` should add `globalSetup: ['<path>/packages/core/src/testing/global-setup.ts']`; without it, the fallback still works, just slower.
- Opt-in env `CG_TEST_DB_TIMING_LOG=<file>`: appends the per-file template setup ms (test-only diagnostics).

## Deviations from spec
None (test infrastructure only; no product code, schema or migrations).

## Self-verification
| Check | Command | Result |
|---|---|---|
| verify.sh | `scripts/verify.sh` | `verify: OK` (core 19 files / 147 passed + 2 skipped, api 11 / 67, mcp 2 / 2, build, e2e 1 passed) |
| core ×5 | `bash tests/time-suite.sh packages/core 5` | **5/5** pass (7.2, 7.4, 7.7, 7.3, 7.6 s) |
| api ×5 | `bash tests/time-suite.sh apps/api 5` | **5/5** pass (4.6, 4.9, 5.5, 5.2, 5.0 s) |
| stress ×3 | `bash tests/stress-suites.sh` (3 separate runs) | **3/3** pass (core exit 0 and api exit 0 each time; 0 leftover snapshot dirs) |
| Ticket Verify | `npm test -w packages/core`, `npm test -w apps/api` | covered by the runs above and verify.sh |

Not verified: GitHub Actions CI (I can't push). The design needs no prior state: `mkdtemp` under `os.tmpdir()`, created and removed per run. `ubuntu-latest` (4 vCPU) gets 2 workers per suite. I didn't add a test for the no-snapshot fallback; it is the previous code path, unchanged.

## Open issues
- The coordinator should confirm the first CI run's timing on `ubuntu-latest` with 2 workers.
- T-008 / golden tests: if they seed C-07 in many files, add the seeded snapshot then (design note above).

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`, L-018)
- I assumed per-file migration was the whole contention cost. The stress run proved otherwise, and worker oversubscription was the rest. Fixed with `maxWorkers: '50%'` after measuring.
- The first verify failed typecheck: the `ProvidedContext` augmentation sat in a file the api tsconfig doesn't include, and `process.env.X` violated an index-signature rule. I moved the augmentation into `test-db.ts` and used bracket access.

## Cost
- see ledger
