# T-006 implementation report (round 1)

- Agent: implementer · Branch: t006-seed-demo-reset · Date: 2026-12-06
- Status: done

## Plan
Written into the ticket's Plan section before coding. Copy:

- Files to touch: `packages/core/src/seed/{fixture,seed,reset,cli,index}.ts` (new), `packages/core/src/seed/seed.test.ts` (new), `packages/core/package.json` (one `./seed` export), root `package.json` (`demo:reset` script), `apps/api/src/db.ts` + `db.test.ts` (seed the in-memory PGlite at local-dev startup), the `CLAUDE.md` "Run locally" line.
- Approach:
  - Rows outside the item model are inserted directly: org id (a fresh UUIDv7, no org table), actors including the Status Agent, projects, phases, memberships and lanes. The agent token comes from `createAgentToken`. Every item is created and moved through `runAction` as its lane owner, with the clock pinned per action to its C-07 offset (`−0` = now − 1 h). Steps run in time order, so the event log is chronological.
  - Schedule (days before now; each lane's last step = its C-07 "Lane last updated"):

    | Lane | Steps | Last |
    |---|---|---|
    | Ana | contract created in Now −7, moved to Done −6 · Phase 2 plan (Now) −3 · kickoff (Next) −1 | −1 |
    | Kenji | Ingest −7, Done −5 · DQ checks −4, Done −2 · Backfill (Now) −1 · Shipments API (Next) −0 | −0 |
    | Amara | Vessels −6, Done −4 · Berth screen (Now) −3 · Usability (Next) −1 | −1 |
    | Lucas | Workspace −9, Done −8 · Time zone bug (Now) −5 | −5 (stale) |
    | Priya | Interview (Now) −2 (C-07 gives no offset) | −2 |
  - `seedDemo(db, { now })` returns the ids and the agent token plaintext. `addInjectionProbe(db, { now })` creates the GC-12 item as Amara, in Next and Phase 2, at Amara's C-07 last-updated time (−1), so her lane freshness still matches C-07.
  - `resetDemo(handle, { now })` runs `DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;`, then `handle.migrate()`, then `seedDemo`. It never uses DELETE or TRUNCATE.
  - `runDemoReset(env, deps)` holds the CLI logic, so the guards are unit-tested: `DEMO_MODE` must be exactly `true` and `DATABASE_URL` is required. `cli.ts` is a thin `tsx` entry. The token is printed once to stdout; refusals go to stderr.
  - `apps/api` `openDb`: in local-dev PGlite mode, seed after migrate and log the token once. The Postgres path is unchanged.
- Tests first: `seed.test.ts`, covering C-07 state, the probe, GC-14 at core level and the CLI guards.

No change from plan.

## Done
- The C-07 world is seeded through the real write path. The 13 items take 18 actions (13 creates and 5 moves into done), each run by its lane owner. Each lane's `lastUpdatedAt` and each done item's `doneAt` fall out of the action timing.
- `addInjectionProbe`: the exact GC-12 title, in Amara's Next and Phase 2. It is not in the default seed.
- `resetDemo` / `npm run demo:reset`: drops and recreates the schemas, migrates, seeds, and prints only the new token.
- In local dev (`CG_LOCAL_DEV=1`), the API is seeded at startup and logs the token once, so the documented local run shows the C-07 board right away.

## Files changed
- `packages/core/src/seed/fixture.ts` (new): C-07 data and the action schedule.
- `packages/core/src/seed/seed.ts` (new): `seedDemo`, `addInjectionProbe`, `resetDemo`.
- `packages/core/src/seed/reset.ts` (new): `runDemoReset` and its refusal messages.
- `packages/core/src/seed/cli.ts` (new): `demo:reset` entry.
- `packages/core/src/seed/index.ts` (new): `@cg/core/seed` exports.
- `packages/core/src/seed/seed.test.ts` (new): 10 tests.
- `packages/core/package.json`: `./seed` export.
- `package.json`: `"demo:reset": "tsx packages/core/src/seed/cli.ts"`.
- `apps/api/src/db.ts`: seeds local-dev PGlite. `PGLITE_NOTICE` text updated, `AGENT_TOKEN_NOTICE` added.
- `apps/api/src/db.test.ts`: the local-dev test now asserts the 5 seeded people and exactly one token line, instead of `actors: []`. The behavior changed on purpose and the assertion is stricter.
- `CLAUDE.md`: "Run locally" mentions the seeded PGlite and `demo:reset`.
- `tickets/T-006-seed-demo-reset.md` (Plan), `docs/LEARNINGS.md` (L-016).

## Interfaces created or changed
`@cg/core/seed`:
- `seedDemo(db: Db, { now: Date }): Promise<SeedResult>`. `SeedResult` holds `{ orgId, agentToken, actors{ana,kenji,amara,lucas,priya,agent}, projects{harbor,internal}, phases{p1,p2,q1}, lanes{…}, items{key→id} }`.
- `addInjectionProbe(db: Db, { now: Date }): Promise<string>` returns the item id. It needs the seed to exist.
- `resetDemo(handle: DbHandle, { now: Date }): Promise<SeedResult>`.
- `runDemoReset(env, { openDb, stdout, stderr, now? }): Promise<number>` returns an exit code. It also exports `REFUSE_DEMO_MODE`, `REFUSE_NO_DB`, `atOffset` and `INJECTION_PROBE_TITLE`.
- `apps/api/src/db.ts`: exports `AGENT_TOKEN_NOTICE`.

## Deviations from spec
- `resetDemo` takes the `DbHandle` (`{ db, migrate }`), not a bare `db`, because it has to re-run the driver's migrator. The brief named it `resetDemo(db)`.
- C-07 gives no "last updated" offset for Priya (Internal Tools). The seed uses −2.
- `addInjectionProbe` creates the probe at now − 1 day (Amara's C-07 last-updated time) rather than at `now`, so the board stays C-07 apart from the probe.
- C-07 does not fix item order within a column. Order follows the actions: Kenji's Done is Ingest (−5) then DQ checks (−2).

## Self-verification
| Check | Command | Result |
|---|---|---|
| verify.sh | `scripts/verify.sh` | `verify: OK`. Core: 15 files, 106 passed, 2 skipped. API: 11 files, 67 passed. MCP: 2 passed. Build OK. E2E: 1 passed. The first run failed on a 5 s timeout in `seed.test.ts`, fixed (see Mistakes). |
| Seed tests | `npm test -w packages/core -- seed` | 1 file, 10 passed |
| demo:reset, DEMO_MODE guard (real CLI) | `npm run demo:reset` (DEMO_MODE unset) | exit 1, stderr: `demo:reset refused: set DEMO_MODE=true to reset the demo database.` |
| demo:reset with `DEMO_MODE=true`, no DATABASE_URL | `DEMO_MODE=true npm run demo:reset` | **Not run.** The headless permission mode rejected the env-prefixed command. Covered by the unit test `refuses without DATABASE_URL`: exit 1, `REFUSE_NO_DB` on stderr, `openDb` never called, nothing printed. |
| demo:reset real-Postgres path | needs `DATABASE_URL` | **SKIPPED.** There is no Postgres on this machine. The same `runDemoReset` → `resetDemo` path is tested on PGlite (`resets, prints only the agent token once, and closes the handle`). |

What the tests cover:
- Exact C-07 state: lanes, items, stages, phases with ordinals, positions, `doneAt` through `deriveDoneAt`, and each lane's `lastUpdatedAt`.
- Lucas is the only stale lane.
- There are 18 chronological events, and each item's create event was written by its lane owner.
- Actors, kinds and org; the agent is owned by Ana; one `read` token that resolves.
- Memberships: Ana is not in Internal Tools, and the agent has no membership.
- The probe is placed exactly and is absent from the default seed.
- GC-14 core level: after a GC-04-like change, reset brings back C-07. There are 18 events, `seq` restarts at 1, and "Validate berth IDs" is gone. The new token differs from the old one, and the old token no longer resolves. DELETE on `event` is still blocked after the reset.
- The CLI refuses when `DEMO_MODE` is unset, `false` or `TRUE`, and when `DATABASE_URL` is missing.

## Open issues
- GC-14 at the API and script level (`npm run test:golden -- GC-14`) belongs to the golden runner. The core logic it needs is exported here.
- Postgres-level reset was not run (SKIPPED above). On Neon, `DROP SCHEMA public CASCADE` needs schema-owner rights.

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`, L-016)
- The filtered seed run passed, but `verify.sh` timed out the first seed test (5.4 s against vitest's 5 s default) while the other PGlite files ran in parallel. Fix: a `beforeAll` warms the template, and the seed `describe`s get a 30 s timeout. No assertion changed.

## Cost
- see ledger

## Round 2 (fix: review findings 1 and 4)

### Plan
- `seed.ts`: fixed `DEMO_ORG_ID` (Meridian Labs) used by `seedDemo`; new `assertResettable(db)` called first in `resetDemo`, throwing `ResetRefusedError` before any DROP.
- `reset.ts`: write `demo:reset target: host=<host> db=<name>` to stderr before opening the DB (no user/password); a `ResetRefusedError` becomes a stderr line and exit 1.
- `seed.test.ts`: guard tests (a)–(d) on PGlite; finding 4 owner check over every event.

### Changes
- **Finding 1.** `assertResettable` lists every base table in `public`. A table with `org_id` must hold only `DEMO_ORG_ID`; an `org` table (none in R1) may hold only that id; any other table must be empty. Otherwise it throws `demo:reset refused: table public.<t> holds data outside the demo org (...). Nothing was dropped.` Empty DBs (no tables, or migrated with no rows) and demo-only DBs pass. `seedDemo` now uses the fixed org id `00000000-0000-7000-8000-00000000c007` instead of a random uuidv7, so the guard can recognise the demo org.
- CLI target line: `describeTarget(url)` returns only hostname and db name. It sits in `runDemoReset`, which `cli.ts` calls, so it's testable. Existing success test now expects exactly that one stderr line (previously "stderr not called").
- **Finding 4.** The seed test asserts 13 `item.create` + 5 `item.move` events, and every event's `actorId` equals its item's lane owner.
- New exports from `@cg/core/seed`: `assertResettable`, `DEMO_ORG_ID`, `DEMO_ORG_NAME`, `ResetRefusedError`, `describeTarget`.

### Tests added
(a) empty DB with no tables resets; (a) migrated empty DB resets; (b) seeded demo DB resets (org id = `DEMO_ORG_ID`); (c) second-org actor → refused, state/events/actors unchanged; (d) foreign `org_id` in `project` only → refused, row kept; `runDemoReset` on a refused target → exit 1, no token, stderr target `host=db.example.test db=pilot`, no credentials, handle closed; `describeTarget` strips credentials.

### Checks (round 2)
- `npm test -w packages/core -- seed` → 17 passed.
- `scripts/verify.sh` → `verify: OK` (core 113 passed / 2 skipped, api 67, mcp 2, build OK, e2e 1 passed).

### Deviations from spec
- None to contracts. The guard is a little stricter than the brief's wording: a `public` table *without* `org_id` that has rows also refuses. That protects a foreign app DB that has no `actor` table. All our tables have `org_id` (D-011), so demo resets are unaffected.

### Mistakes and fixes
- The first `verify.sh` failed lint (`no-unnecessary-type-assertion` on a double cast of `db.execute`). Fixed by assigning to `unknown` first. Too small for a LEARNINGS entry.
