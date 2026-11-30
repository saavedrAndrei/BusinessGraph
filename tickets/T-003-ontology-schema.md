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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
