# T-003 test report (round 1)

- Agent: tester · Branch tested: t003-ontology-schema · Commit: see git log · Date: 2026-12-06
- Verdict: PASS (AC 6 SKIPPED / unproven: no real Postgres on this machine)

## Acceptance criteria
| Criterion | Result | Evidence (command, output, screenshot path) |
|---|---|---|
| 1. Eight tables, each with `org_id` | PASS | `ontology.schema.test.ts` queries information_schema: exactly actor, actor_token, event, item, lane, phase, project, project_member, each `org_id` NOT NULL. Column keys of Drizzle tables checked against Zod shapes. |
| 2. Constraints | PASS | `npm test -w packages/core -- ontology` → 21 passed, 1 skipped. Each asserted by a test that would fail if the constraint were dropped: stage CHECK (`'blocked'` → 23514), kind CHECK (`'robot'` → 23514), UNIQUE(project_id, actor_id) on lane (23505), `seq` bigserial (information_schema `bigint` + `nextval` default, increasing seqs), FKs: every `referential_constraints.delete_rule` is `NO ACTION`; deleting an actor with events or a lane with items raises 23503. Gaps I found: `event_action_check`, `event_object_type_check` and the event→actor FK had no test, so I added `ontology.tester-extra.test.ts` (all pass). Not covered: `item_version_check` (a minor extra, not an AC). |
| 3. Zod and TS types equal C-01 | PASS | `ontology.types.test.ts` uses `expectTypeOf().toEqualTypeOf()` against literal C-01 shapes. `packages/core/tsconfig.json` includes `src` (so test files are compiled), and `scripts/verify.sh` typecheck passed. `doneAt` is only in Zod; no `done_at` column (schema test). Zod uses `strictObject`. F1: the `doneAt` doc comment in `types.ts` reads "latest move into done … `payload.before` is null OR `before.stage <> 'done'`" ✓. |
| 4. `createTestDb()` < 1 s, parallel-safe | PASS | `npm test -w packages/core -- ontology.testdb --silent=false`, run twice. Run 1: `createTestDb cold=618 warm_max=80`. Run 2: `createTestDb cold=617 warm_max=88`. The isolation test creates two DBs concurrently via `Promise.all`; the insert in A is invisible in B. Test files also ran in parallel in the full suite. Even the cold call is under 1 s. |
| 5. DB guard on `event` | PASS | `ontology.event-guard.test.ts`: UPDATE, DELETE and TRUNCATE are each rejected (SQLSTATE 23001, messages checked); INSERT works and the row is unchanged; the drop-schema and re-migrate path works and both triggers are re-created. Migration `0001_event_immutable.sql` has a row trigger for UPDATE/DELETE and a statement trigger for TRUNCATE. |
| 6. Migrations on real Postgres | SKIPPED (unproven) | No Postgres on this machine. `ontology.postgres.test.ts` is gated with `describe.skipIf(!process.env.TEST_DATABASE_URL)` and was skipped (1 skipped). Read for correctness: it creates a temp database, migrates twice (idempotent), selects from all 8 tables, asserts TRUNCATE on event throws, and drops the DB in `finally`. Looks correct but has never been run. The test that runs (`createDb` without a URL throws, with a `createPgliteDb` hint) passes, which covers F2. |

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| none named by the ticket | n/a | |

## Regression
- `scripts/verify.sh` → `verify: OK` (typecheck, lint and prettier, core 20 passed + 1 skipped before my additions, api 2, mcp 2, build, e2e 1).
- After adding my tests: `npm test -w packages/core -- ontology` → 6 files, 21 passed, 1 skipped. Prettier was applied to my file.

## Failures for the implementer
None. Follow-up: run `ontology.postgres.test.ts` with `TEST_DATABASE_URL` set on a machine with Postgres before relying on AC 6.

## Cost
- Model: Sonnet 5.5 · Tokens in/out: see ledger · Cost: see ledger
