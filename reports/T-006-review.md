# T-006 review report (round 1, CODE mode)

- Agent: reviewer (fresh context: read only the ticket, spec sections and the diff) · Date: 2026-12-07
- Verdict: **NO BLOCKERS**

## Independent recomputation of C-07 (from `fixture.ts` STEPS + `atOffset`)
| Lane | Done (done at) | Now | Next | Last step = last updated | C-07 |
|---|---|---|---|---|---|
| Ana | contract −7 → done −6 | P2 plan −3 | kickoff −1 | −1 | ✓ |
| Kenji | ingest −7 → done −5 · DQ −4 → done −2 | backfill −1 | shipments API −0 (now − 1 h) | −0 | ✓ |
| Amara | vessels −6 → done −4 | berth screen −3 | usability −1 | −1 | ✓ |
| Lucas | workspace −9 → done −8 | tz bug −5 | none | −5 → 5 d > 3 d: stale | ✓ |
| Priya (Internal Tools only) | none | interview −2 | none | −2 (C-07 silent; documented) | ✓ |

Phases, ordinals, roles, Status Agent (owner Ana, `read`, no membership) and org id on every directly inserted row match. 13 items, 18 events, all through `runAction` with the owner actor. Same-offset ties sort stably and only cross lanes, so the per-lane order holds. The test's expected table is written independently of `fixture.ts`. That is good.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | major | `packages/core/src/seed/reset.ts:22-39`, `seed.ts:183-189` | The only guard before `DROP SCHEMA public CASCADE` is the `DEMO_MODE=true` env var. The deployed demo host also runs with `DEMO_MODE=true` (C-04), so an operator with that in their shell and a `DATABASE_URL` for any other database (a future pilot or a shared Neon branch) wipes every table in `public` irreversibly, with no confirmation and no output naming the target. The spec permits this, but one cheap check makes it safe. | Before dropping anything, refuse unless the target is empty (no `public.org` table) or contains only the org `Meridian Labs`. Write the target host/db name (no credentials) to stderr. Add a unit test for the refusal. |
| 2 | minor | `packages/core/src/seed/seed.ts:183-189` | The reset is not atomic. If `migrate()` or `seedDemo` fails after the DROPs, the DB is left empty or half-seeded. A rerun recovers, so the impact is low. | Wrap `seedDemo` in `db.transaction`, or at least document "rerun on failure" in the refusal/help text. |
| 3 | minor | (verification gap) `cli.ts`, `reset.ts` on real Postgres | `DROP SCHEMA public` → `CREATE SCHEMA public` → migrate was only exercised on PGlite. On Postgres 15+/Neon, the recreated `public` is owned by the current role, and grants and extensions may differ. The tester recorded this as SKIPPED. | Before the first hosted demo, run `DEMO_MODE=true npm run demo:reset` once against a disposable Neon branch, then hit `/api/demo/actors`. Track it in T-013 or the deploy ticket. |
| 4 | minor | `packages/core/src/seed/seed.test.ts:184-188` | The owner check covers only `item.create`. The 5 `item.move` events are not checked for actor (the tester noted this too). | Assert that every event's `actorId` equals the owner of its item's lane. |
| 5 | minor | `packages/core/src/seed/seed.ts:158-178` | `addInjectionProbe` writes an event with `occurredAt` = −1 day after the −0 event, so the log is no longer chronological by `seq` once the probe is added. GC-12 does not depend on this, but any "log is chronological" assertion in T-013 would fail. | Document this in the JSDoc, or create the probe at −0 minus 1 minute. That would change Amara's freshness, though, so documenting it is preferable. |
| 6 | minor | `packages/core/package.json:27-31`, `docs/LEARNINGS.md:120`, `seed.test.ts:7` | Merge risk with T-007: it will also add an export next to `./seed` (trivial textual conflict) and may also claim `L-016`. The seed test imports `deriveDoneAt` from `done-at.ts`, which T-007 edits, so a signature change breaks this test. | Merge T-006 first. T-007 then rebases, renumbers its learning, and keeps `deriveDoneAt(db, item)` or updates `seed.test.ts`. |

## Checks
- [x] Matches the ticket's acceptance criteria and contracts. C-07 recomputed (table above). `seedDemo`, `addInjectionProbe`, `resetDemo` and `runDemoReset` are exported via `@cg/core/seed` (package export with `@cg/source` and dist conditions).
- [x] `demo:reset` refuses without exactly `DEMO_MODE=true` and without `DATABASE_URL`, before opening any connection (tested). It uses `DROP SCHEMA` and never DELETE/TRUNCATE. The test proves the append-only trigger is recreated.
- [x] Token plaintext: returned once and printed once (stdout in the CLI; one `log` line in `CG_LOCAL_DEV` PGlite only). Only the hash is stored. postgres.js notices are muted (`client.ts:45`), so stdout carries only the token. The `DATABASE_URL` startup path in `apps/api/src/db.ts` is unchanged.
- [x] Plan vs. what was built: matches the ticket plan. The deviations (Priya −2, probe at −1, `resetDemo(handle)`) are reasonable and documented.
- [x] No out-of-scope changes. The `CLAUDE.md` "Run locally" line is updated, as listed in the plan.
- [x] No weakened or deleted tests. `db.test.ts` was tightened: the empty-actors expectation was replaced with the C-07 people, and a token-line assertion was added. The 30 s describe timeout plus template warm-up (L-016) change no assertion. A 30 s timeout against roughly 5 s observed under load is a robust margin.
- [x] Error, empty and permission states: refusals go to stderr with exit 1, and seed failures throw with the action error. Note finding 1 about the target database.
- [x] No secrets, real names or client data. All names are the fictional C-07 ones.

`scripts/verify.sh` (reviewer run, 2026-12-07): exit 0. Typecheck, lint, tests (core 15 files, 106 passed / 2 skipped; api; mcp), build and e2e all passed.

## Round 2 re-check (CODE mode, commit `2b87175`)

- Verdict: **NO BLOCKERS**. Finding 1: **fixed**. Finding 4: **fixed**.

**Finding 1 (guard).**
- `resetDemo` calls `assertResettable(handle.db)` before the first `DROP` (`seed.ts`, `resetDemo`).
- The guard lists every base table in `public`. A table with `org_id` passes only if `org_id is distinct from DEMO_ORG_ID` matches no row, so NULL org ids also refuse. A table without `org_id` must be empty; the one exception is an `org` table, which may hold only the demo id.
- Every table in the current schema has `org_id` (`schema.ts`). Unknown tables without it refuse when non-empty. A non-demo database therefore cannot be dropped, and the refusal surfaces as exit 1 with "Nothing was dropped."
- The guard and the DROPs use the same `handle` (same database). They are separate statements, not one transaction (see minor R2-1).

**stderr target line.**
- `describeTarget` builds its output from `URL.hostname` and `pathname` only.
- Userinfo, the query string (including `?password=`), and the fragment are never printed.
- A key/value DSN or other unparseable value prints a fixed placeholder.
- A test asserts that the user and password are absent from all stderr output.

**Fixed demo org id.**
- Each reset drops `public`, so the reused id cannot collide.
- `seedDemo` still targets an empty DB.
- GC-14 (`resetDemo (GC-14, core level)`) passes, and so do the T-005 api auth tests (api 67/67).

**Guard tests.**
- Tests (c) "second org" and (d) "foreign org_id, no demo rows" expect `ResetRefusedError` and check that the data is unchanged. Both would fail if the guard were removed.
- The `runDemoReset` refusal test expects exit 1, so it would fail too.
- Tests (a) empty / empty-migrated and (b) demo-only are positive cases. They would not fail without the guard, but they prove the guard does not over-refuse. That is correct for those cases.

**Finding 4.** The test now asserts 13 `item.create` and 5 `item.move` events, and that every event's actor equals the owner of its item's lane.

| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| R2-1 | minor | `packages/core/src/seed/seed.ts` `resetDemo` | The check and the DROPs are not atomic. On a pooled postgres.js handle, they may also run on different connections. A concurrent writer could insert a foreign row in between. For a single-operator demo tool, the risk is negligible. | Optionally run the guard and the DROPs in one `db.transaction` (Postgres DDL is transactional). |
| R2-2 | minor | `packages/core/src/seed/seed.test.ts` `describeTarget` test | No test case covers a query-string password. The code is safe by construction. | Add `postgres://h/db?password=x` and assert that `x` does not appear. |

`scripts/verify.sh` (reviewer run, round 2): exit 0. Core 113 passed / 2 skipped; api 67 passed; mcp 2 passed; build and e2e passed.

Housekeeping: the reviewer accidentally created an untracked empty-content scratch file, `reports/T-006-review.md.tmp-ignore`. It was not committed. Delete it.

## Cost
- see ledger
