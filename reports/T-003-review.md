# T-003 review report (round 1, PLAN mode)

- Agent: reviewer (fresh context: read only the ticket, spec sections, the plan and the branch diff) · Date: 2026-12-06
- Verdict: **APPROVE** (with 3 major and 5 minor items to address in the code round; none is costly to undo)

The data model matches ARCHITECTURE §3 and C-01. All 8 tables are there with `org_id` (D-011). Event is append-only and has no FK on `object_id`, so history survives deletes (C-03). There's no `done_at` column. `version`, `position`, the `token_hash` unique key, `scopes` and `revoked_at` are all present, and the `project_member` PK plus the actor index support read policy. The scope is core-only: no actions, policy, queries or seed. The dependencies are pinned exactly.

## Answers to the implementer's questions
1. **org table: keep a bare uuid.** No contract reads org data. Adding an `org` table and FKs later is a cheap additive migration with one row. The seed (T-006) can use a constant `MERIDIAN_ORG_ID`.
2. **Actor CHECK: yes.** It enforces the §6/C-07 invariant (agents have an owner, people don't) at the lowest layer, and it still holds in v2.
3. **Block TRUNCATE: yes.** C-06 already says reset recreates the whole database. Without this trigger, TRUNCATE would wipe the log without any error.
4. **drizzle-kit: keep it.** It's dev-only and never ships in runtime or build output. The generated SQL is committed and reviewed in the diff. Revisit when drizzle-kit drops `@esbuild-kit`.
5. **Three exports: yes.** This keeps PGlite and postgres.js out of the web bundle at almost no cost.
6. **Real-PG test: use a dedicated `TEST_DATABASE_URL`.** A test suite must never pick up the app's `DATABASE_URL`, which on Vercel or in CI may point at the demo or production DB (finding 3). Creating and dropping a temp database inside it is fine.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | major | reports/T-003-impl.md:72 (§5) | The `doneAt` rule ("latest event whose `after.stage = 'done'`") is wrong. C-06 puts `stage` in every payload, so renaming a done item (allowed by D-012) produces `after.stage='done'` and moves `doneAt` to the rename time. C-01 says "latest **move into** done". | Write the rule into the hand-off and doc comment as: latest event for the item where `after->>'stage' = 'done'` AND (`before` IS NULL OR `before->>'stage' <> 'done'`). The existing index still serves it. |
| 2 | major | reports/T-003-impl.md:88 (§7) | `createDb()` silently falls back to an **in-memory PGlite** when `DATABASE_URL` is unset. A deployed API missing the variable would accept writes and lose them, and PGlite WASM would end up in the API function bundle. | Make the driver explicit. `createDb({ url })` requires a URL and throws if it's missing. Expose a separate `createPgliteDb()` for local dev and tests, or add an explicit `{ driver: 'pglite' }` option. |
| 3 | major | reports/T-003-impl.md:91 (§7), AC 6 | The real-PG test is gated on `DATABASE_URL`, so it runs automatically wherever that variable is set, including against the demo or production DB. This AC also can't be proven here. | Gate it on `TEST_DATABASE_URL` (`describe.skipIf`). Keep the `db:migrate` CLI on `DATABASE_URL`. The impl and test reports must mark AC 6 **SKIPPED / unproven**, and the coordinator must leave it unticked until someone runs it (CI or Andrei) and logs the result. |
| 4 | minor | reports/T-003-impl.md:84 (§6) | Asserting cold < 1000 ms on the first call (WASM start plus migrations) under parallel Vitest forks could be flaky on loaded CI machines. | Assert the AC on the warm calls (max of 5). Print cold and assert it against a looser bound (for example 3 s), or keep cold < 1 s and note any CI flake in LEARNINGS. Keep the `createTestDb cold= warm_max=` line so the measurement is repeatable. |
| 5 | minor | reports/T-003-impl.md:37-41 | `now()` defaults on `occurred_at`, `created_at`, `updated_at` and `last_updated_at` conflict with T-004 (injectable clock) and T-006 (C-07 offsets) if actions rely on them. Also, `now()` is the transaction start time. | Keep the defaults only as a fallback. Add a schema doc comment saying actions must set every timestamp from the injected clock. |
| 6 | minor | reports/T-003-impl.md:43 | The CHECK `scopes <@ ARRAY['read']` hard-codes R1, so v2 write scopes will need a migration. That's acceptable (the change is cheap and deliberate). | Keep it. Add a comment pointing at §9 (v2). |
| 7 | minor | tickets/T-003-ontology-schema.md:43 | ARCHITECTURE §7 names `packages/core/ontology/`, but the plan uses `src/domain/types.ts`. | Use `src/ontology/` (types) next to `src/db/`. That matches the architecture and the `-- ontology` test filter. |
| 8 | minor | package-lock.json | The lockfile churn is +2448/−1124 for 5 new deps ("re-nesting"). I didn't check every root entry, and unknown counts as a finding. | In the impl report, confirm that the resolved versions of the root devDeps (typescript, vitest, eslint, playwright, hono) are unchanged versus `main`, for example by comparing `npm ls --depth=0` on both. |

## Checks
- [x] Plan meets every AC: tables and fields (C-01/§3), constraints (unique lane, stage and kind checks, bigserial seq, no cascade), Zod with derived `doneAt` (compile-time `toEqualTypeOf` against literal C-01 types), `createTestDb` timing and isolation, the event trigger with a test. The real-PG AC is mapped to a test but is skipped without a server (finding 3).
- [x] Fits ARCHITECTURE: core is framework-free. The DB is in its own export. Policy, actions and queries are deferred to T-004 and T-007.
- [x] Downstream needs covered: T-004 (`version`, `position`, the event payload as jsonb, `lane.last_updated_at`), T-005 (`token_hash` unique, `scopes`, `revoked_at`, `actor.kind`/`owner_actor_id`), T-006 (DROP SCHEMA reset path, explicit timestamps), T-007 (`project_member` PK plus the actor index, the event `(object_type, object_id, seq)` index, the board index `(lane_id, stage, position)`). `doneAt` needs the correction in finding 1.
- [x] UUIDv7 generated in the app (PG 17 has no `uuidv7()`). `timestamptz` read as `Date` and converted with `toISOString()`, which matches `z.iso.datetime()`. This is simple and correct.
- [x] `createTestDb`: a template per file plus `clone()` is sound for Vitest's per-file module isolation. Memory is handled through `close()`.
- [x] Scope is minimal. Deps are pinned exactly (`git diff main -- packages/core/package.json`).
- [x] No secrets, real names or client data in the plan.

## Cost
- see ledger
