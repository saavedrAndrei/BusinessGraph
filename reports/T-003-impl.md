# T-003 implementation report (round 1, BUILD)

- Agent: implementer · Branch: t003-ontology-schema · Date: 2026-12-06
- Status: done. AC 6 (real Postgres) is **SKIPPED / unproven**: no Postgres or Docker on this machine.

## Plan
The plan below is the approved round 1 plan, kept as written. Where the plan review changed it, the build follows the review. See "Plan review decisions applied" below.

### 0. Shape of the change
Everything lives in `packages/core`. Three entry points so the web bundle never pulls in database code:

| Export | Contents | Used by |
|---|---|---|
| `@cg/core` | Zod schemas + TS types (C-01, C-06), `uuidv7()` | web, api, mcp |
| `@cg/core/db` | Drizzle tables, `createDb()`, `migrateDb()`, `Db` type | api, scripts |
| `@cg/core/testing` | `createTestDb()` | tests only |

Each export gets the same `@cg/source` / `types` / `default` triple the current `.` export uses.

### 1. Tables (`src/db/schema.ts`, Drizzle `pg-core`)
Conventions: snake_case columns, camelCase TS keys. All IDs are `uuid` with **no DB default**. The app sets them with `$defaultFn(uuidv7)` (see §2). Every table has `org_id uuid NOT NULL` (D-011). There is no `org` table in ARCHITECTURE §3, so `org_id` has no foreign key in R1 (question 1). FKs use the Postgres default `ON DELETE NO ACTION` (nothing cascades anywhere, not only on event).

**actor** (C-01 Actor; §3 Actor)
| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | no | app UUIDv7 | PK |
| org_id | uuid | no | — | index `actor_org_idx` |
| kind | text | no | — | CHECK `kind IN ('person','agent')` |
| display_name | text | no | — | |
| owner_actor_id | uuid | yes | — | FK → actor.id. Proposed CHECK `(kind = 'agent') = (owner_actor_id IS NOT NULL)` (question 2) |

**project** (C-01 Project): id uuid PK · org_id uuid NN (index) · name text NN.

**phase** (C-01 Phase): id uuid PK · org_id uuid NN · project_id uuid NN FK → project · name text NN · ordinal integer NN CHECK `ordinal >= 1` · UNIQUE (project_id, ordinal).

**project_member** (§3 ProjectMember, not in C-01): org_id uuid NN · project_id uuid NN FK → project · actor_id uuid NN FK → actor · role text NN CHECK `role IN ('member','lead')` · **PK (project_id, actor_id)** · index (actor_id), used by the "projects I'm a member of" read.

**lane** (C-01 Lane): id uuid PK · org_id uuid NN · project_id uuid NN FK → project · actor_id uuid NN FK → actor · parent_lane_id uuid NULL FK → lane.id · last_updated_at timestamptz NN default `now()` · **UNIQUE (project_id, actor_id)** (also serves lookups by project) · index (actor_id).

**item** (C-01 Item): id uuid PK · org_id uuid NN · lane_id uuid NN FK → lane · phase_id uuid NN FK → phase · title text NN · stage text NN CHECK `stage IN ('next','now','done')` · position integer NN CHECK `position >= 0` · version integer NN default 1 CHECK `version >= 1` · created_at timestamptz NN default `now()` · updated_at timestamptz NN default `now()` · index (lane_id, stage, position) for board columns · index (phase_id). **There is no `done_at` column** (§5).

**event** (C-01 Event; C-06): seq **bigserial** NN UNIQUE (Drizzle `bigserial({ mode: 'number' })`) · id uuid PK · org_id uuid NN · occurred_at timestamptz NN default `now()` · actor_id uuid NN FK → actor (NO ACTION, so an actor with events can't be deleted) · action text NN CHECK `action IN ('item.create','item.rename','item.move','item.delete')` · object_type text NN CHECK `object_type = 'item'` · object_id uuid NN, **deliberately no FK** (history must survive item deletion, C-03) · payload jsonb NN typed `.$type<EventPayload>()` · index (object_type, object_id, seq) for history and doneAt · index (org_id, seq) for the ordered log.

**actor_token** (§3 ActorToken; C-04): id uuid PK · org_id uuid NN · actor_id uuid NN FK → actor · token_hash text NN UNIQUE (SHA-256 hex) · scopes text[] NN default `'{read}'` CHECK `scopes <@ ARRAY['read']::text[] AND cardinality(scopes) > 0` · created_at timestamptz NN default `now()` · revoked_at timestamptz NULL · index (actor_id).

Cross-row org consistency (for example, `item.org_id` equal to its lane's org) is **not** enforced by the DB in R1. It can be added later with composite FKs `(org_id, id)` if multi-org arrives. The action layer sets it.

### 2. IDs and timestamps
- **IDs:** SPEC §4 says UUIDv7. PGlite 0.6 is Postgres 17, which has no `uuidv7()` (added in PG 18), and `gen_random_uuid()` is v4. So I'll generate in the app: `src/ids.ts` exports `uuidv7()` (~15 lines, `crypto.getRandomValues` plus a 48-bit ms timestamp, version 7, variant 10), with no dependency. Wired via `$defaultFn` so inserts that leave out `id` still get one. Unit test: version nibble = 7, variant bits, parses as `z.uuid()`, timestamp prefix ordered across ms.
- **Timestamps:** `timestamp(..., { withTimezone: true, mode: 'date' })`. Rows come back as `Date` (UTC instant). Domain objects carry `date.toISOString()` (`2026-12-06T10:00:00.000Z`), which matches `z.iso.datetime()` (UTC `Z` only). Converting rows to C-01 objects belongs to the read layer (T-007). T-003 only proves the round trip (insert a known instant, read it back, `toISOString()` equal). I didn't choose `mode: 'string'` because Postgres returns `2026-12-06 10:00:00+00`, which isn't ISO 8601 with `T`/`Z`. Sub-millisecond precision is lost in `Date`. Event ordering uses `seq`, never time, so this is harmless.

### 3. Migrations
- `packages/core/drizzle.config.ts` (`dialect: 'postgresql'`, `schema: './src/db/schema.ts'`, `out: './drizzle'`).
- `npm run db:generate -w packages/core` → `drizzle-kit generate` → `drizzle/0000_<name>.sql` + `drizzle/meta/_journal.json` + snapshot. Generated, committed, not hand-edited.
- Trigger: `drizzle-kit generate --custom --name event_immutable` creates an empty, journaled `drizzle/0001_event_immutable.sql` that I fill by hand. That way Drizzle's migrator runs both files in order and tracks them in `drizzle.__drizzle_migrations`. Future generated migrations continue after it, because the snapshot ignores triggers and won't try to drop it.
- Applied at runtime by `migrateDb(db)`, which calls `drizzle-orm/pglite/migrator` or `drizzle-orm/postgres-js/migrator` with `migrationsFolder` resolved via `new URL('../../drizzle', import.meta.url)`. That path is correct from both `src/db/` and `dist/db/`.
- `.prettierignore` gets `packages/core/drizzle/` so `prettier --check` in verify.sh doesn't fail on generated JSON and SQL.

### 4. Event immutability vs `demo:reset`
`0001_event_immutable.sql`:
```sql
CREATE FUNCTION event_block_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'event is append-only (% blocked)', TG_OP USING ERRCODE = 'restrict_violation'; END $$;
CREATE TRIGGER event_no_update_delete BEFORE UPDATE OR DELETE ON event FOR EACH ROW EXECUTE FUNCTION event_block_mutation();
CREATE TRIGGER event_no_truncate BEFORE TRUNCATE ON event FOR EACH STATEMENT EXECUTE FUNCTION event_block_mutation();
```
- **TRUNCATE:** row-level triggers do **not** fire on TRUNCATE, so without the second trigger `TRUNCATE event` would silently empty the log. I add a statement-level `BEFORE TRUNCATE` trigger so the log is fully append-only (question 3).
- **Reset path:** C-06 says `demo:reset` recreates the whole demo database. That means dropping the database, or `DROP SCHEMA public CASCADE; DROP SCHEMA drizzle CASCADE;`, then `migrateDb` + seed. `DROP` doesn't fire DML triggers, so reset isn't blocked. Reset must **not** use DELETE or TRUNCATE. I'll record that in the `client.ts` doc comment for the T-0xx reset ticket. Test: in a test DB, drop both schemas, re-migrate, and the tables and trigger exist again, with an empty event table.
- No owner bypass (no `session_replication_role` tricks) is provided.

### 5. `doneAt` is derived
- Only in the Zod `Item` (`doneAt: z.iso.datetime().nullable()`). No column, no generated column, no view in T-003.
- T-007 (reads) computes it: if `item.stage = 'done'`, it's the `occurred_at` of the latest event for that item whose `payload->'after'->>'stage' = 'done'` (covers both `item.create` with stage done and `item.move` into done). Otherwise null. The index `event(object_type, object_id, seq)` serves this lookup.
- Test: `getTableColumns(item)` has no `doneAt`, and the generated SQL contains no `done_at`.

### 6. `createTestDb()`
```ts
// @cg/core/testing
export interface TestDb { db: Db; client: PGlite; close(): Promise<void> }
export function createTestDb(): Promise<TestDb>;
```
- **Speed:** a module-level `templatePromise` (lazy, once per test file, since Vitest isolates modules per file) creates an in-memory `new PGlite()` and runs `migrateDb`. Each call returns `await template.clone()` (a real PGlite API: `clone(): Promise<PGliteInterface>`) wrapped with `drizzle({ client, schema })`. So migrations run once per file, and every test gets an independent copy.
- **Fallback if clone or cold start is > 1 s:** a Vitest `globalSetup` migrates once and writes `dumpDataDir('none')` to a temp tarball; each call then does `new PGlite({ loadDataDir })`. I'll only switch if measurement says so.
- **Isolation:** in-memory only (no data dir on disk), so parallel test files and parallel worktrees share nothing. Each file owns its template. `close()` closes the clone.
- **Measurement (repeatable):** `ontology.testdb.test.ts` times each call with `performance.now()`: (a) the cold call in a fresh file (includes template migration), (b) 5 warm calls. It prints `createTestDb cold=<ms> warm_max=<ms>` via `console.info`, and asserts cold < 1000 and warm_max < 1000. Tester: `npm test -w packages/core -- ontology` and read the printed line. Isolation test: write an actor in DB A, and DB B doesn't see it.

### 7. Real Postgres
- **Driver:** `postgres` (postgres.js) 4.2.0 + `drizzle-orm/postgres-js`. It's pure JS, works against local Postgres and Neon's TCP endpoint (`sslmode=require`), and has no native build.
- **Selection:** `createDb({ url = process.env.DATABASE_URL } = {})` returns postgres.js when `url` is set, otherwise an in-memory PGlite (local dev). Both return the shared `Db` type (`PgDatabase<PgQueryResultHKT, typeof schema>`). That's the T-015 Neon seam: only `createDb` changes if we later move to `@neondatabase/serverless`.
- **CLI:** `npm run db:migrate -w packages/core` → `tsx src/db/migrate.ts`, which runs migrations against `DATABASE_URL` (it refuses to run without it).
- **Environment:** I have no evidence of a Postgres server here, and the allowed commands can't start one. **This criterion can't be proven in this environment.** It must be reported as SKIPPED, not passed.
- **Test:** `ontology.postgres.test.ts` with `describe.skipIf(!process.env.DATABASE_URL)`, so Vitest lists it as *skipped*. When it runs, it's non-destructive: it connects to `DATABASE_URL`, runs `CREATE DATABASE cg_t003_<random>`, migrates that database, asserts the 8 tables exist and the event UPDATE is rejected, then drops the database. It needs the CREATEDB privilege (question 6).

### 8. Zod schemas and types (`src/domain/types.ts`)
- `Stage = z.enum(['next','now','done'])`, `ActorKind`, `Freshness`, `ActionName = z.enum([4 names])`, `ProjectRole = z.enum(['member','lead'])` (§3, used by policy later).
- `Actor`, `Project`, `Phase`, `Lane`, `Item`, `Event`, `EventPayload` exactly as C-01: ids `z.uuid()`, timestamps `z.iso.datetime()`, `ordinal` `int().min(1)`, `position`/`version` `int()`, `seq` `int().positive()`, payload `{ before: Item.partial().nullable(), after: Item.partial().nullable() }`. Each is exported as `const X` and `type X = z.infer<typeof X>`. Objects are strict (`z.strictObject`), so a stray `orgId` on Phase or Lane is rejected.
- **Proof:** `ontology.types.test.ts` writes C-01 literally as plain TS types (`ExpectedItem` etc.) and asserts `expectTypeOf<Item>().toEqualTypeOf<ExpectedItem>()` for every type. This is enforced by `tsc` in `npm run typecheck` (tests are in `tsconfig` `include`). Parse tests: a valid fixture of each type parses; a bad stage, kind, non-UUID id, non-ISO timestamp, `ordinal: 0`, or an extra key fails.
- **DB ↔ Zod drift test:** for each table, the camelCase column keys equal the Zod keys, minus `doneAt` (Item) and plus `orgId` (DB-only on phase, lane and item).

### 9. Dependencies (installed with `--save-exact` in `packages/core` so I could read the real APIs)
| Package | Version | Kind | Why |
|---|---|---|---|
| drizzle-orm | 0.45.4 | dep | ORM and migrator (ARCHITECTURE §2) |
| @electric-sql/pglite | 0.6.1 | dep | Tests DB plus local dev DB (§2). Runtime dep because `createDb()` falls back to it |
| postgres | 4.2.0 | dep | Real Postgres / Neon driver for `DATABASE_URL` |
| zod | 4.6.7 | dep | Contracts (SPEC §4) |
| drizzle-kit | 0.31.11 | devDep | Generates the SQL migrations from the schema |

`npm install` reported **4 moderate vulnerabilities**, all from drizzle-kit's transitive old `esbuild` (`@esbuild-kit/*`, deprecated). They're dev-only and never in runtime or the build output (question 4). There's no separate `uuid` package (`src/ids.ts`).

### 10. Tests first, and risks
Order: `ontology.types.test.ts` → `ontology.schema.test.ts` (each CHECK, UNIQUE (project_id, actor_id) on lane, FK rejects, no cascade: deleting an item leaves its events and deleting an actor with events fails, bigserial seq increments) → `ontology.event-guard.test.ts` (UPDATE, DELETE and TRUNCATE each raise; INSERT still works; drop + re-migrate works) → `ontology.testdb.test.ts` → `ontology.postgres.test.ts` → `ids` test.

Risks:
1. `clone()` or cold PGlite start may exceed 1 s on a slow machine. I'll measure, and fall back to the `loadDataDir` tarball.
2. Memory: one PGlite WASM instance per clone (~tens of MB). Tests must `close()`. I'll add `afterEach(close)` in examples.
3. Drizzle's `Db` union type across the PGlite and postgres-js drivers may need a cast in `createDb`. It's contained in one file.
4. Generated SQL drift: someone edits `schema.ts` without regenerating. Mitigation: the DB↔Zod drift test catches column mismatches. A `drizzle-kit check` step is not added to verify.sh (out of scope).
5. The real-Postgres criterion stays unproven until someone runs with `DATABASE_URL` (CI or Andrei).
6. TypeScript 6 / Vitest 5 with drizzle-orm 0.45 types: not yet checked by compiling. Typecheck runs after the first schema file.

### Plan review decisions applied (round 1 build)
| Item | Applied as |
|---|---|
| Q1 | `org_id` is a bare `uuid NOT NULL`, no `org` table, no FK. |
| Q2 | `actor_owner_check`: `(kind = 'agent') = (owner_actor_id IS NOT NULL)`. Tested both directions. |
| Q3 | Statement-level `BEFORE TRUNCATE` trigger on `event`. Tested. |
| Q4 | drizzle-kit 0.31.11 stays a devDependency. |
| Q5 | Three exports: `@cg/core`, `@cg/core/db`, `@cg/core/testing`. |
| Q6 / F3 | Real-PG test gated on `TEST_DATABASE_URL` (`describe.skipIf`). `db:migrate` CLI stays on `DATABASE_URL`. AC 6 reported **SKIPPED / unproven**. |
| F1 | `doneAt` rule replaces plan §5: latest event for the item where `after->>'stage' = 'done'` AND (`before` IS NULL OR `before->>'stage' <> 'done'`). Written as the doc comment on `Item.doneAt` in `src/ontology/types.ts`. Renaming a done item doesn't move `doneAt`. Hand-off to T-007. |
| F2 | Replaces plan §7 selection: `createDb({ url })` throws `createDb: a Postgres connection URL is required (set DATABASE_URL). For local dev or tests, call createPgliteDb() explicitly.` for `undefined` or `''`. PGlite only via `createPgliteDb()`. Both drivers load by dynamic `import()`, so neither is statically pulled into a bundle that doesn't call it. Tested. |
| F4 | Warm max of 5 calls asserted < 1000 ms (the AC). Cold asserted < 3000 ms. The line `createTestDb cold=<ms> warm_max=<ms>` is printed. |
| F5 | `schema.ts` header: actions must set every timestamp from the injected clock; the `now()` defaults are only a fallback. |
| F6 | `scopes` CHECK kept, with a comment pointing to ARCHITECTURE §9 (v2). |
| F7 | Types live in `src/ontology/types.ts` (not `src/domain/`). Ticket Plan updated. |
| F8 | See Self-verification: root devDeps resolve to exactly the versions pinned in root `package.json`, and to `main`'s pins for hono. |

## Done
- All 8 R1 tables in Drizzle (`src/db/schema.ts`), with `org_id` on each, and the constraints from the plan: lane UNIQUE (project_id, actor_id), CHECKs on stage, kind, agent owner, ordinal, position, version, role, action, object_type and scopes, `event.seq` bigserial UNIQUE, and every FK `NO ACTION` (no cascade anywhere). `event.object_id` has no FK. No `done_at` column.
- Migrations: `drizzle/0000_hot_terror.sql` (generated by drizzle-kit, not edited) and `drizzle/0001_event_immutable.sql` (created by `drizzle-kit generate --custom`, filled in by hand: a function plus UPDATE/DELETE row triggers and a TRUNCATE statement trigger, raising `restrict_violation` 23001). Both are in `drizzle/meta/_journal.json`.
- Zod and TS types for C-01 and C-06 (`src/ontology/types.ts`), checked at compile time with `toEqualTypeOf` against C-01 written out literally. `EventPayload.before/after` use `.exactOptional()` per field, so the inferred type equals `Partial<Item>` under `exactOptionalPropertyTypes` (`Item.partial()` would give `key?: T | undefined`, which the type test rejected).
- `uuidv7()` in `src/ids.ts` (no dependency), used as `$defaultFn` for every `id`.
- `createDb`, `createPgliteDb`, `wrapPglite`, `migrationsFolder` (`src/db/client.ts`), the `db:migrate` CLI (`src/db/migrate.ts`), and `createTestDb` (one migrated in-memory template per test file, plus `clone()` per call).
- Measured `createTestDb`: cold 586–602 ms and warm max 76–104 ms over 3 runs. The `loadDataDir` fallback wasn't needed.

## Files changed
- `packages/core/package.json`: `exports` `./db` and `./testing`; scripts `db:generate`, `db:migrate`. Deps unchanged from the plan round.
- `packages/core/tsconfig.json`: include `drizzle.config.ts`, so ESLint's project service can parse it.
- `packages/core/drizzle.config.ts` (new)
- `packages/core/drizzle/0000_hot_terror.sql`, `0001_event_immutable.sql`, `meta/_journal.json`, `meta/0000_snapshot.json`, `meta/0001_snapshot.json` (new)
- `packages/core/src/ids.ts`, `src/ontology/types.ts`, `src/db/{schema,client,migrate,index}.ts`, `src/testing/{test-db,index}.ts` (new); `src/index.ts` (re-exports)
- Tests (new): `src/ontology/ontology.types.test.ts`, `src/db/ontology.schema.test.ts`, `src/db/ontology.event-guard.test.ts`, `src/db/ontology.postgres.test.ts`, `src/testing/ontology.testdb.test.ts`
- `.prettierignore`: `packages/core/drizzle/`
- `tickets/T-003-ontology-schema.md` (Plan section: path and review updates), `docs/LEARNINGS.md` (L-011), this report

## Interfaces created or changed
```ts
// @cg/core (adds to health)
export function uuidv7(now?: number): string;
export const Stage, ActorKind, Freshness, ActionName, ProjectRole, Actor, Project, Phase, Lane,
  Item, EventPayload, Event;   // Zod schemas; same-named TS types via z.infer

// @cg/core/db
export * from schema;                // actor, project, phase, projectMember, lane, item, event, actorToken
export * as schema;                  // namespace for drizzle({ schema })
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export interface DbHandle { db: Db; migrate(): Promise<void>; close(): Promise<void> }
export interface PgliteDbHandle extends DbHandle { client: PGlite }
export function createDb(o: { url: string | undefined }): Promise<DbHandle>;   // throws without url
export function createPgliteDb(): Promise<PgliteDbHandle>;                    // in-memory, not migrated
export function wrapPglite(client: PGlite): Promise<PgliteDbHandle>;
export const migrationsFolder: string;

// @cg/core/testing
export type TestDb = PgliteDbHandle;
export function createTestDb(): Promise<TestDb>;   // migrated, empty, isolated; call close()
```
- Change vs plan: the plan's free `migrateDb(db)` became `handle.migrate()`. Each handle knows its driver's migrator, so there's no driver sniffing, and nothing has to import both drivers.
- For T-004/T-007: with the driver-neutral `Db`, `db.execute()` returns `unknown` rows. Use the query builder, or narrow to a driver for raw SQL (L-011).
- Reset (T-006): `DROP SCHEMA public CASCADE; DROP SCHEMA drizzle CASCADE; CREATE SCHEMA public;`, then `migrate()` and seed. Proven on PGlite in `ontology.event-guard.test.ts`. Never DELETE/TRUNCATE `event`.

## Deviations from spec
None. Additions beyond the ticket text, all approved in plan review: TRUNCATE trigger, actor owner CHECK, R1 `scopes` CHECK, DB-only `org_id` on phase, lane, item and project_member.

## Self-verification
| Check | Command | Result |
|---|---|---|
| verify.sh | `scripts/verify.sh` | **pass** (`verify: OK`): typecheck 4 workspaces + root; eslint + prettier clean; tests core 6 files, 20 passed, 1 skipped; api 2/2; mcp 2/2; build all 4; e2e 1 passed |
| Ticket check | `npm test -w packages/core -- ontology` | **pass**: 5 files, 19 passed, 1 skipped (the real-PG test) |
| Timing line | `npm test -w packages/core -- ontology.testdb --silent=false` | `createTestDb cold=586 warm_max=104` (an earlier run printed `cold=602 warm_max=76`). Vitest 5 hides `console` output of passing tests by default, so add `--silent=false` to see the line. |
| AC 1 tables | `ontology.schema.test.ts` | pass: 8 tables, `org_id NOT NULL` on each, Zod↔DB key drift test |
| AC 2 constraints | `ontology.schema.test.ts` | pass: stage/kind/owner/ordinal/position/scopes CHECKs (23514), lane + phase + member + token UNIQUE (23505), FK reject (23503), no cascade (all `delete_rule = NO ACTION`; item delete keeps events; actor with events and lane with items can't be deleted), seq bigint + `nextval` + increasing |
| AC 3 types | `npm run typecheck` (`toEqualTypeOf`) + parse tests | pass; no `doneAt`/`done_at` column |
| AC 4 createTestDb | `ontology.testdb.test.ts` | pass: warm_max < 1000 ms, cold < 3000 ms, two concurrent DBs isolated |
| AC 5 event guard | `ontology.event-guard.test.ts` | pass: UPDATE, DELETE, TRUNCATE each raise 23001 with `event is append-only (<op> blocked)`; INSERT works; drop + re-migrate restores both triggers on an empty table |
| AC 6 real Postgres | `ontology.postgres.test.ts` (gated on `TEST_DATABASE_URL`) | **SKIPPED / unproven.** No Postgres or Docker on this machine. Not run against any server. The `createDb` no-URL guard part of this file runs and passes. The coordinator should leave AC 6 unticked until someone runs `TEST_DATABASE_URL=postgres://… npm test -w packages/core -- ontology.postgres` and logs the result. |
| F8 root devDeps | `npm ls --depth=0` vs root `package.json` and `git show main:apps/api/package.json` | unchanged: typescript 6.0.3, vitest 5.1.2, eslint 10.16.0, @playwright/test 1.65.1, hono 4.13.23 (apps/api, same pin as `main`). Also @eslint/js 10.0.1, typescript-eslint 8.74.0, prettier 3.10.1, tsx 4.23.15, vite 8.4.0, @types/node 24.19.4, all equal to the pins. `git diff main -- package.json apps` is empty. |

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`, L-011)
| Mistake | Caught by | Fix |
|---|---|---|
| Real-PG test read raw `db.execute()` rows, which are `unknown` on the driver-neutral `Db`. It failed typecheck only, because the test is skipped at runtime. | `scripts/verify.sh` typecheck | Assert each table through typed `db.select().from(table)` |
| `npx drizzle-kit generate --custom` from the repo root found no config | command error | `npm run db:generate -w packages/core -- --custom --name event_immutable` |
| `Item.partial()` didn't equal C-01 `Partial<Item>` under `exactOptionalPropertyTypes` | `toEqualTypeOf` type test | Per-field `.exactOptional()` payload schema |
| ESLint couldn't parse `drizzle.config.ts`; unused destructured vars in two tests | `npx eslint packages/core` | Added the file to `tsconfig.json` include; used `Item.omit()` / `delete` |

## Cost
- see ledger
