# T-017: Shared migrated PGlite template for tests (test infrastructure)

| Field | Value |
|---|---|
| Story | none (test infrastructure; LEARNINGS L-012, L-014, L-016) |
| Contracts | T-003 AC4 (`createTestDb()` < 1 s), `scripts/verify.sh` |
| Depends on | T-007 (merged) |
| Risk | low (tests only; no product code) |
| Security-relevant | no |
| Budget | $4 · max 3 rounds |
| Branch | t017-shared-test-db-template |

*Added by the coordinator with Andrei's approval on 2026-12-07, after four tickets (T-004, T-005, T-006, W5 integration) hit PGlite cold-start timeouts under parallel test load.*

## Goal
Each test file stops migrating its own database. A migrated (and optionally seeded) PGlite snapshot is built once per test run and loaded by every file. The suites are then stable under load with Vitest's default timeouts, and later tickets (T-008 adds many API test files) stop paying for it.

## Acceptance criteria
- [ ] A Vitest `globalSetup` (shared helper, used by `packages/core` and `apps/api`) migrates PGlite once per run and writes a snapshot (`dumpDataDir`) to a temp location. `createTestDb()` loads it (`loadDataDir`) instead of running migrations per file. Its API and isolation guarantees are unchanged.
- [ ] Optional seeded snapshot: `createSeededTestDb({ now })`, or a documented equivalent, gives a C-07-seeded database at a **fixed** demo clock, for API and golden tests. If seeding can't be snapshotted correctly because `now` varies, document why and skip it.
- [ ] The raised timeouts are removed (`apps/api` `testTimeout: 30_000`, the seed test's `{ timeout: 30_000 }`, and any warm-up added only for timing) **or** each one kept has a measured reason written next to it. No assertion is weakened, and the T-003 timing test still passes in its isolated `timing` project.
- [ ] Stability: `npm test -w packages/core` and `npm test -w apps/api` each pass **5 out of 5** runs. Then **3 runs with both suites started at the same time** (simulating agent load) all pass.
- [ ] Before/after measurement in the report: wall time of each suite and the per-file DB setup time (cold and warm).
- [ ] Works in CI (`.github/workflows/verify.yml`) and in a fresh worktree with no prior state. The temp snapshot is cleaned up. Parallel worktrees don't share or collide on the snapshot path.

## Verify
```bash
scripts/verify.sh
npm test -w packages/core
npm test -w apps/api
```

## Out of scope
- Product code, schema, migrations
- Real-Postgres tests (they stay gated on `TEST_DATABASE_URL`)

## Plan (written by the implementer before coding)
- Files to touch: new `packages/core/src/testing/global-setup.ts`; `packages/core/src/testing/test-db.ts`; `packages/core/vitest.config.ts`, `apps/api/vitest.config.ts` (add `globalSetup`, drop `testTimeout: 30_000`); `packages/core/src/seed/seed.test.ts` (drop `SLOW` and the warm-up `beforeAll`); new `tests/time-suite.sh`, `tests/stress-suites.sh`; report + LEARNINGS L-012/L-014/L-016.
- Approach: measure first (`tests/time-suite.sh`, per-file template time via `CG_TEST_DB_TIMING_LOG`). `globalSetup` migrates one PGlite (PGlite 0.6.1 `dumpDataDir('none')`), writes the tar into `mkdtemp(os.tmpdir()/cg-test-db-<pid>-XXXXXX)`, `project.provide('cgTestDbSnapshot', path)`, and its teardown removes the dir. `createTestDb()` keeps its signature: per file, the template is `PGlite.create({ loadDataDir })` from the injected snapshot, then `clone()` per call. No snapshot injected (run outside these configs) → fall back to migrating, as today.
- Seeded snapshot: skipped unless a consumer exists. Only `seed.test.ts` calls `seedDemo`, and it tests seeding itself; no API/golden test seeds. Documented in the report.
- Tests to write first: none new (infra). Existing `ontology.testdb.test.ts` (isolation + < 1 s warm / < 3 s cold) is the contract test; stability via 5× each suite and 3× `tests/stress-suites.sh`.
- Plan review needed: no (low risk) → reviewed by: coordinator
