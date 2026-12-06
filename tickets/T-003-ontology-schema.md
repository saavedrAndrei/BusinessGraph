# T-003: Ontology schema, migrations and test database helper

| Field | Value |
|---|---|
| Story | US-02..US-09 (data foundation) |
| Contracts | C-01, C-06; ARCHITECTURE §3 |
| Depends on | T-002 |
| Risk | high (data model) |
| Security-relevant | no |
| Budget | $10 · max 3 rounds |
| Branch | t003-ontology-schema |

## Goal
All release 1 objects exist as Drizzle tables and Zod types in `packages/core`, with migrations and a helper that gives every test a fresh PGlite database.

## Acceptance criteria
- [ ] Tables: actor, project, phase, project_member, lane, item, event, actor_token, each with `org_id` (D-011) and the fields in ARCHITECTURE §3 / SPEC C-01.
- [ ] Constraints: unique (project_id, actor_id) on lane; stage check (`next|now|done`); kind check (`person|agent`); event `seq` bigserial; foreign keys with no cascading deletes on event.
- [ ] Zod schemas and exported TS types match C-01 exactly (`doneAt` is derived, not stored).
- [ ] `createTestDb()` returns a migrated PGlite instance in < 1 s; tests can run in parallel files.
- [ ] A DB-level guard prevents UPDATE/DELETE on `event` (trigger), with a test proving it.
- [ ] Migrations run against both PGlite and a real Postgres URL (`DATABASE_URL`).

## Golden cases that must pass
- none directly (enables all)

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm test -w packages/core -- ontology
```

## Out of scope
- Actions, policy, queries
- Seed data

## Plan (written by the implementer before coding)
Full plan (tables, IDs, migrations, test DB, real Postgres, risks): `reports/T-003-impl.md` §Plan. Summary:

- Files to touch (all in `packages/core/` unless noted):
  - `package.json` (deps, `exports` for `.`, `./db`, `./testing`, scripts `db:generate`, `db:migrate`), `drizzle.config.ts`, `tsconfig.json` (include `drizzle.config.ts`)
  - `src/ontology/types.ts` (Zod + TS types for C-01/C-06; moved from `src/domain/` per plan review F7), `src/ids.ts` (UUIDv7, no dependency)
  - `src/db/schema.ts` (8 Drizzle tables), `src/db/client.ts` (`createDb`, `migrateDb`, `Db` type), `src/db/migrate.ts` (CLI), `src/testing/test-db.ts` (`createTestDb`)
  - `drizzle/0000_<generated>.sql` (drizzle-kit), `drizzle/0001_event_immutable.sql` (hand-written via `drizzle-kit generate --custom`), `drizzle/meta/*`
  - `src/index.ts`, `src/db/index.ts`, `src/testing/index.ts` (exports)
  - tests: `src/**/ontology.*.test.ts`
  - root `.prettierignore` (ignore generated `packages/core/drizzle/meta/`)
- Approach: Drizzle `pg-core` schema is the single DB definition; drizzle-kit generates SQL; one custom migration adds the event guard trigger. Zod schemas mirror C-01 exactly; DB-only columns (`org_id` on phase/lane/item) stay out of the API types; `doneAt` exists only in Zod. UUIDv7 generated in the app (`$defaultFn`). Timestamps are `timestamptz` in `mode: 'date'`, converted with `toISOString()` by the read layer. `createTestDb()` migrates one in-memory template per test file once, then returns `template.clone()`. Real Postgres via `postgres` (postgres.js) through `createDb({ url })`, which throws without a URL; PGlite only via explicit `createPgliteDb()` (plan review F2). Real-PG test gated on `TEST_DATABASE_URL` (F3/Q6).
- Tests to write first: `ontology.types.test.ts` (compile-time type equality + parse), `ontology.schema.test.ts` (columns, constraints, FKs, no `done_at`), `ontology.event-guard.test.ts` (UPDATE/DELETE/TRUNCATE blocked; drop + re-migrate works), `ontology.testdb.test.ts` (timing < 1 s, isolation), `ontology.postgres.test.ts` (skipped unless `DATABASE_URL`).
- Plan review needed: yes → reviewed by: reviewer, round 1 PLAN mode: APPROVE (`reports/T-003-review.md`)
