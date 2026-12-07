# T-006 test report (round 1)

- Agent: tester · Branch tested: t006-seed-demo-reset · Commit: see git log · Date: 2026-12-06
- Verdict: PASS (Postgres path SKIPPED, no Postgres available)

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| 1. Seed builds org, projects, phases, 5 people, memberships, lanes, agent + token, and all items via `runAction` as owners at C-07 offsets | PASS | `seed.test.ts` expected table checked field by field against SPEC C-07 (not copied from `fixture.ts`): titles, stages, phases, ordinals 1/2 and Discovery 1, done dates −6/−5/−2/−4/−8, lastUpdatedAt Ana −1, Kenji −1 h, Amara −1, Lucas −5, Priya −2, Lucas has no Next. Event log: 18 events (13 creates + 5 moves), chronological, each item's create actor = lane owner. Agent owned by Ana, scope `read`, hash ≠ plaintext, memberships hide Internal Tools from Ana and agent. `npm test -w packages/core -- seed` → 10 passed. |
| 2. `demo:reset` refuses unless `DEMO_MODE=true`; drops and recreates DB; prints the token once | PASS (Postgres SKIPPED) | `npm run demo:reset` (unset) → exit 1, stderr "demo:reset refused: set DEMO_MODE=true…". Unit tests: refuses for unset / `false` / `TRUE` and without `DATABASE_URL` (openDb never called, nothing on stdout). Reset path on PGlite: DROP SCHEMA drizzle/public CASCADE → migrate → seed, no DELETE/TRUNCATE; stdout called once with the token only; handle closed. Token plaintext is only in the return value and stdout; the DB holds only the hash. Real Postgres path SKIPPED: no Postgres here. |
| 3. Exported `seedDemo(db,{now})` and `addInjectionProbe(db)`, probe not in default seed | PASS | Both exported from `@cg/core/seed`. Probe has the exact GC-12 title, in Amara's Next, Phase 2; her lastUpdatedAt stays −1. A test confirms 0 probe rows after the default seed. |
| 4. Test asserts seeded board equals C-07 | PASS | `toEqual(C07)` on the full per-project, per-person state, plus the phases and stale-lane assertions (only Lucas stale at 3 days). |

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| GC-14 (core level) | PASS | Test applies a GC-04-like change (Kenji adds "Validate berth IDs" and moves it to Done), then `resetDemo`: state equals C-07, 18 events, seq restarts at 1, all events belong to seed items, the new token ≠ the old, the old token no longer resolves, the new one does, and DELETE on `event` is still blocked. API/script-level GC-14 belongs to the golden runner (out of this ticket). |

## Deviations
- `resetDemo` takes `DbHandle`: ok (needs `migrate`; consistent with GC-14 "recreate").
- Priya's lane at −2: ok (C-07 gives no value; not asserted by any golden case; documented in the test).
- Probe created at −1 day: ok (keeps Amara's C-07 freshness; GC-12 specifies only title and position).

## Regression
- `scripts/verify.sh` → `verify: OK` (typecheck, lint, core 106 passed / 2 skipped, api 67, mcp 2, build, e2e 1).
- `npm test -w packages/core` ×2 → 15 files, 106 passed / 2 skipped both times (7.6 s, 11.4 s). No flakiness or timeouts seen with the 30 s seed timeout (L-016).
- `npm test -w apps/api` → 67 passed.
- No tests added: the existing coverage asserts each criterion against independently written C-07 values.

## Failures for the implementer
None. Minor note, not a failure: the event-actor check covers only `item.create`; the 5 moves into done are not checked for actor, though the seed code uses the lane owner.

## Cost
- see ledger
