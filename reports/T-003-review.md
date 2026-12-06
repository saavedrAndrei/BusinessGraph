# T-003 review report (round 1, CODE mode)

- Agent: reviewer (fresh context: ticket, SPEC C-01/C-06, ARCHITECTURE §3/§7, branch diff; impl/test reports read only after forming a view) · Date: 2026-12-06
- Verdict: **NO BLOCKERS** (0 blocker, 0 major, 4 minor)
- The round 1 PLAN-mode review (APPROVE, F1–F8) is in git history at `d0d8de1`.

The code does what the approved plan said. All 8 tables have `org_id NOT NULL` and match ARCHITECTURE §3. `0000_hot_terror.sql` matches `schema.ts` line for line: columns, CHECKs, uniques, indexes, and FKs that are all `ON DELETE no action`. `event.object_id` deliberately has no FK. There is no `done_at`. Zod types equal C-01, enforced at compile time by `toEqualTypeOf` against literal C-01 shapes. `0001_event_immutable.sql` blocks UPDATE and DELETE with a row trigger and TRUNCATE with a statement trigger, and `DROP SCHEMA` is not affected (tested). Scope is clean: no actions, policy, queries or seed. No secrets. Names are the fictional C-07 cast.

## Plan findings applied
| # | Applied | Evidence |
|---|---|---|
| F1 doneAt rule | yes | `ontology/types.ts:63-68`: "latest move into done" with the `before` IS NULL or `before.stage <> 'done'` condition. Matches C-01. |
| F2 no silent PGlite fallback | yes | `db/client.ts:32-39` throws without a URL. PGlite is only reachable through explicit `createPgliteDb()`. Tested in `ontology.postgres.test.ts:13-16`. |
| F3 real-PG gated on TEST_DATABASE_URL | yes | `ontology.postgres.test.ts:10,19` uses `describe.skipIf(!TEST_DATABASE_URL)`, creates a temp DB and drops it. AC 6 is marked SKIPPED / unproven in both reports. |
| F4 timing assertion | yes | `ontology.testdb.test.ts:8-29`: warm max < 1 s (AC), cold < 3 s, and the measurement line is printed. |
| F5 now() fallback comment | yes | `db/schema.ts:7-9` |
| F6 scopes CHECK comment | yes | `db/schema.ts:193` |
| F7 `src/ontology/` | yes | `packages/core/src/ontology/types.ts` |
| F8 lockfile root devDeps | yes | Spot-checked `package-lock.json`: typescript 6.0.3, vitest 5.1.2, eslint 10.16.0, @playwright/test 1.65.1, hono 4.13.23, vite 8.4.0 and root esbuild 0.28.2. These match the pins in the impl report. The remaining churn is drizzle-kit's nested esbuild trees. |

## Specific checks
- **Bundle isolation (Q5):** `@cg/core` (`src/index.ts`) exports only health, `uuidv7` and the Zod types (zod only). DB code lives behind `./db` and `./testing`, and drivers load through dynamic `import()`. The web build is unchanged at 219 kB and contains no PGlite or postgres.js.
- **Tests fail if the constraint is removed (spot-checked two):** (1) Event guard: without the trigger, `UPDATE` succeeds and `pgError` throws "expected the statement to fail" (`ontology.event-guard.test.ts:16,50-56`). (2) Lane unique: without `lane_project_actor_uq`, the second insert succeeds, `pgCode` returns `undefined`, and the `UNIQUE` assertion fails (`ontology.schema.test.ts:159-161`). The trigger test also asserts SQLSTATE 23001 and the message, so an unrelated failure would not pass it.
- **`scripts/verify.sh`:** I ran it: OK. Core: 7 files, 22 passed, 1 skipped (real PG). Typecheck, lint, build and e2e all pass.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | reports/T-003-impl.md:119 | This line still says the real-PG criterion stays unproven "until someone runs with `DATABASE_URL`". The test is now gated on `TEST_DATABASE_URL` (lines 130 and 197 are correct). A reader following line 119 would set the wrong variable, which is the exact risk F3 removed. | Change it to `TEST_DATABASE_URL`. |
| 2 | minor | tickets/T-003-ontology-schema.md:22 vs reports/T-003-impl.md:184 | AC 6 says "real Postgres URL (`DATABASE_URL`)". The test uses `TEST_DATABASE_URL` (by design, F3), but "Deviations from spec" says "None". | Add one line under Deviations: AC 6 is proven through `TEST_DATABASE_URL`, while the `db:migrate` CLI uses `DATABASE_URL`. Coordinator: leave AC 6 unticked until a real-PG run is logged. |
| 3 | minor | packages/core/src/db/client.ts:30 | `migrationsFolder` resolves relative to `import.meta.url`, which works from `src/` and `dist/`. If T-00x bundles the API for Vercel with esbuild, `import.meta.url` will point at the bundle and the `drizzle/` folder won't ship. | No change now. Note it for the deploy ticket: run migrations from `npm run db:migrate` (or include `packages/core/drizzle/` in the function files) rather than inside the bundled API. |
| 4 | minor | packages/core/src/testing/test-db.ts:9-18 | The per-file template PGlite is never closed. That's harmless in Vitest because the worker exits, but in long-lived processes (watch mode) memory grows per file. | Optional: export a `closeTemplate()` for teardown, or leave as is and add a comment. |

## Checks
- [x] ACs 1–5 met and tested (tables and `org_id`, constraints, Zod = C-01 with derived `doneAt`, `createTestDb` < 1 s with isolation, event guard with tests).
- [ ] AC 6 (real Postgres) **unproven**: the test exists and is correctly gated, but nobody has run it. Not a blocker for the code. The AC stays unticked.
- [x] Contracts: C-01 types are exact. C-06 is append-only at the DB level, and the reset path is documented in code (`client.ts:7-9`, `schema.ts:11-12`) and tested.
- [x] ARCHITECTURE: core is framework-free. The DB is in its own export. Layout follows §7.
- [x] No tests weakened or deleted. The tester's extra tests (`ontology.tester-extra.test.ts`) cover the event action, object type and actor FK.
- [x] Scope: core only. The `.prettierignore` and `tsconfig` changes are needed and minimal. LEARNINGS has one entry (L-011).
- [x] No secrets, `.env` files, real names or client data.

## Cost
- see ledger
