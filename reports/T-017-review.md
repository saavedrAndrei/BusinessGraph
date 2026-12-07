# T-017 review report (round 1, mode: code)

- Agent: reviewer (fresh context: read only the ticket, spec sections and the diff) · Date: 2026-12-07
- Verdict: **NO BLOCKERS** → APPROVE

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | `packages/core/src/testing/test-db.fallback.test.ts:1-26` | The test is named "snapshot / fallback", but the committed configs always register `globalSetup`, so CI only exercises the snapshot path. The fallback (migrate in place) was shown once with an uncommitted config (see the test report). If the fallback breaks later, nothing will catch it. | Either rename the test to describe what it checks (snapshot clone is migrated and isolated), or add a tiny committed `vitest.nosnapshot.config.ts` to the eslint/tsconfig include and run it in `verify.sh`. Renaming is enough for v1. |
| 2 | minor | `apps/api/vitest.config.ts:12`, `packages/core/vitest.config.ts:18` | `maxWorkers: '50%'` is justified by stress measurements (slowest test went from 7–10 s to 2.6 s) and fixes real CPU oversubscription. Nothing is hidden: each file still gets its own database, so the worker count only changes contention, not correctness. On a 2-core runner, though, each suite gets **one** worker, so every file runs serially. CI wall time on `ubuntu-latest` (4 vCPU → 2 workers) was not measured. | After the first CI run, the coordinator checks wall time. If it regresses, use `process.env.CI ? undefined : '50%'`. CI runs one suite at a time, so the oversubscription that `50%` guards against doesn't happen there. |
| 3 | minor | `packages/core/src/testing/test-db.ts:13-31` | `test-db.ts` is not a `*.test.ts` file, so it builds into `dist/testing/` (the `./testing` export). It now contains a `declare module 'vitest'` augmentation and a dynamic `import('vitest')`. That's harmless today: the import is guarded by try/catch, and only tests consume the file. But it does tie the published `testing` entry to vitest. `global-setup.ts` also lands in `dist/`. | No action for v1. When T-005 review finding 5 (keeping test helpers out of `dist/`) is picked up, exclude `src/testing/global-setup.ts` there too. |
| 4 | minor | `packages/core/src/testing/global-setup.ts:15-29` | Crash behavior: a run killed before teardown leaves one `cg-test-db-<pid>-*` dir (two in `packages/core`, because there's one per Vitest project). It never breaks a later run, because `mkdtemp` makes every path unique, but nothing ever cleans these dirs up. | Optional: in setup, delete `cg-test-db-*` dirs older than a day. Or accept it, since the OS cleans `$TMPDIR`. |

## Focus checks (from the brief)
- **Isolation: OK.** `createTestDb()` still builds one template per file (module-scoped `template` promise in each isolated worker module) and calls `clone()` for every database. The only thing shared across files and workers is the read-only tar on disk, and each file reads it into its own in-memory PGlite. The `ontology.testdb.test.ts` isolation test is unchanged. The new probe test also shows that two calls share no data.
- **Collisions and cleanup: OK.** The path is `mkdtemp(tmpdir()/cg-test-db-<pid>-XXXXXX)`, unique per run, per project, per worktree and per stress-script process. Teardown is `rm -rf` of that dir. Vitest calls the globalSetup teardown even when tests fail. If setup fails, it removes the dir in a `catch`. A crash leaves at most one dir per project, and it can't collide with a later run (finding 4).
- **Fallback: OK.** If `inject` returns nothing or throws, the template migrates in place, the same as before. If the path is injected but the file is missing, `readFile` throws loudly. A stale snapshot isn't possible: the snapshot is built from the current migrations at the start of every run and never reused. A half-migrated database also isn't possible: `dumpDataDir` only runs after `migrate()` resolves, and a failing migrate makes the whole run fail in setup.
- **No weakened tests: OK.** I compared `db.test.ts` with whitespace ignored: the only change is the added `{ timeout: 15_000 }`, and every assertion is identical. `seed.test.ts` only drops `SLOW` and the warm-up `beforeAll`. The timing thresholds and the `timing` project are untouched. The removed timeouts (`testTimeout: 30_000`, the seed test's `30_000`) are backed by 5/5, 5/5 and 3/3 stress passes at default timeouts. The one kept timeout has a measured reason next to it: real startup path, 5.08 s under stress, about 3× headroom. Note that the T-003 "cold < 3 s" check now measures loading the snapshot instead of migrating. That still satisfies the AC as written ("`createTestDb()` < 1 s"); it is not a weakened assertion.
- **`maxWorkers: '50%'`: justified.** The intermediate measurement (snapshot only, default workers, stress run failed) is in the impl report. A 2-core CI runner gets 1 worker per suite, which is fine but serial; see finding 2.
- **Scope: OK.** No product code, schema or migrations were touched. In LEARNINGS, L-012 gets one appended status line, and L-014 and L-016 only have their `Status:` lines extended (status and pointer). New entry L-018 is appended at the end.

## Checks
- [x] Matches the ticket's acceptance criteria and contracts. The seeded snapshot was skipped with a reason, as the ticket allows.
- [x] Plan vs. what was built: the one difference (`maxWorkers`) is explained with measurements.
- [x] No out-of-scope changes
- [x] No weakened or deleted tests
- [x] Error, empty and permission states handled (setup failure, missing snapshot, no Vitest context)
- [x] No secrets, real names or client data
- Not done by me: I couldn't re-run the tests. Bash test commands were denied in this headless session. Pass evidence comes from the implementer (verify OK; 5/5, 5/5, 3/3) and the tester (verify OK; 3/3, 3/3, 2/2; 0 leftover dirs). I verified the code paths above by reading them. CI is still unverified (finding 2).

## Cost
- see ledger
