# T-006: Seed fixture and demo reset

| Field | Value |
|---|---|
| Story | US-09 |
| Contracts | C-07; D-014 |
| Depends on | T-004, T-005 |
| Risk | low |
| Security-relevant | no |
| Budget | $5 · max 3 rounds |
| Branch | t006-seed-demo-reset |

## Goal
`npm run demo:reset` recreates exactly the C-07 fictional world through the real actions, so every demo and every golden case starts from the same state.

## Acceptance criteria
- [ ] Seed builds Meridian Labs, both projects, phases, 5 people, memberships, lanes, the Status Agent and its token, and all items via `runAction` as their owners, with timestamps at the C-07 offsets from demo now.
- [ ] `npm run demo:reset` refuses unless `DEMO_MODE=true`; drops and recreates the demo database; prints the agent token once.
- [ ] Exported `seedDemo(db, { now })` for tests, plus `addInjectionProbe(db)` for GC-12/AQ-05 (not part of the default seed).
- [ ] A test asserts the seeded board content equals C-07 (lanes, items, stages, phases, done dates, Lucas stale).

## Golden cases that must pass
- GC-14

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
DEMO_MODE=true npm run demo:reset
```

## Out of scope
- Read queries (T-007)
- UI

## Plan (written by the implementer before coding)
- Files to touch: `packages/core/src/seed/{fixture,seed,reset,cli,index}.ts` (new), `packages/core/src/seed/seed.test.ts` (new), `packages/core/package.json` (one `./seed` export), root `package.json` (`demo:reset` script), `apps/api/src/db.ts` + `db.test.ts` (seed in-memory PGlite at local-dev startup), `CLAUDE.md` "Run locally" line.
- Approach:
  - Rows outside the item model (actors incl. Status Agent, projects, phases, memberships, lanes; org id is a fresh UUIDv7) are inserted directly; the agent token via `createAgentToken`. Every item is created/moved through `runAction` as its lane owner, with the clock fixed per action at its C-07 offset (`−0` = now − 1 h). Steps are sorted by time so the event log is chronological.
  - Schedule (days before now; last step = C-07 "Lane last updated"): Ana create→now −7, move→done −6, Now −3, Next −1 · Kenji Ingest −7→done −5, DQ −4→done −2, Backfill −1, Expose API −0 · Amara Model −6→done −4, Berth screen −3, Usability −1 · Lucas Workspace −9→done −8, Time zone bug −5 (stale) · Priya Interview −2 (C-07 gives no offset).
  - `seedDemo(db, { now })` returns ids + agent token plaintext. `addInjectionProbe(db, { now })` creates the GC-12 item as Amara in Next/P2 at Amara's C-07 last-updated time (−1), so lane freshness still matches C-07.
  - `resetDemo(handle, { now })`: `DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public;` → `handle.migrate()` → `seedDemo`. Takes the `DbHandle` (needs `migrate`). Never DELETE/TRUNCATE.
  - `runDemoReset(env, deps)` holds the CLI logic (guards: `DEMO_MODE=true`, `DATABASE_URL` required) so it is unit-testable; `cli.ts` is a thin `tsx` entry. Token printed once to stdout; refusals to stderr.
  - `apps/api` `openDb`: in local-dev PGlite mode, seed after migrate and log the token once. Postgres path unchanged.
- Tests to write first: `seed.test.ts` — seeded state equals C-07 (lanes, items, stages, phases, positions, doneAt, lastUpdatedAt, Lucas stale, memberships hide Internal Tools from Ana/agent, all items created via events by owners); probe; GC-14 core-level reset (GC-04-like change → reset → C-07 again, only seed events, new token ≠ old, old token no longer resolves); CLI guards.
- Plan review needed: no (low risk) → reviewed by: n/a
