# T-004: Action registry, write policy and event log

| Field | Value |
|---|---|
| Story | US-03, US-04, US-05, US-06 |
| Contracts | C-02 (core side), C-06; D-006, D-012 |
| Depends on | T-003 |
| Risk | high (write path, permissions) |
| Security-relevant | yes |
| Budget | $10 · max 3 rounds |
| Branch | t004-actions-policy-events |

## Goal
`item.create`, `item.rename`, `item.move` and `item.delete` exist as the only write path in `packages/core`: validated, owner-only, versioned, and each writes exactly one event and updates lane freshness in one transaction.

## Acceptance criteria
- [ ] Registry: `runAction(actor, name, input)` returns `{ ok, result, eventId }` or a typed error with C-02 codes.
- [ ] Owner-only writes: any action on another actor's lane → `FORBIDDEN`; agents (kind `agent`) → `FORBIDDEN` for every action.
- [ ] Rules: title trimmed 1–200; phase must belong to the lane's project (`RULE_VIOLATION phase_not_in_project`); deleting a `done` item → `RULE_VIOLATION done_items_cannot_be_deleted` (D-012); stale version → `VERSION_CONFLICT`.
- [ ] Positions: create/move append to the end of the target column.
- [ ] Each success writes exactly one event (C-06 payload) and sets `lane.last_updated_at`; failures write nothing (tested).
- [ ] Clock is injectable for tests.

## Golden cases that must pass
- GC-05, GC-06, GC-07 (core-level now; HTTP-level in T-008)

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm test -w packages/core -- actions policy
```

## Out of scope
- HTTP routes (T-008)
- Read queries (T-007)
- Auth/session (T-005)

## Plan (written by the implementer before coding)
Full plan with rationale: `reports/T-004-impl.md` (round 1, plan only).

- Files to touch (only `src/actions/`, `src/policy/`, tests, one export line each in `package.json` and `src/index.ts`; no `schema.ts`/`drizzle/` change):
  - `packages/core/src/actions/schemas.ts`: Zod input schemas, `ActionErrorCode`, result types. No DB imports, so it's safe for the web bundle and re-exported from the root (`src/index.ts`, +1 line).
  - `packages/core/src/actions/run-action.ts`: `runAction`, the registry, the transaction, events.
  - `packages/core/src/actions/errors.ts`: the `ActionError` class, thrown inside the transaction to roll back.
  - `packages/core/src/actions/index.ts`: new subpath `@cg/core/actions` (+1 `exports` entry in `package.json`). Exports `runAction`, types and the policy helpers.
  - `packages/core/src/policy/write-policy.ts`: `isProjectMember`, `canWriteLane` and `assertPersonActor`. These are pure checks plus one membership query.
  - Tests: `src/actions/actions.fixture.ts` (test-only), `src/actions/actions.*.test.ts`, `src/policy/policy.test.ts`.
- Approach: `runAction(ctx: { db, clock, onInternalError? }, actor: Actor, name: string, input: unknown)` returns `Promise<ActionSuccess | ActionFailure>`, which mirrors the C-02 body. The order of checks:
  1. Unknown name → `NOT_FOUND`.
  2. Actor is an agent (or missing in DB) → `FORBIDDEN`.
  3. Zod input schema fails → `VALIDATION_FAILED`. It's state-independent, so it leaks nothing.
  4. Open a transaction. Target doesn't exist, or caller isn't a `project_member` → `NOT_FOUND`.
  5. Not the caller's lane → `FORBIDDEN`.
  6. Lock the lane row `FOR UPDATE`, then re-read the item `FOR UPDATE`.
  7. Rules → `RULE_VIOLATION`.
  8. Conditional `UPDATE`/`DELETE … WHERE id AND version` returns 0 rows → `VERSION_CONFLICT`.
  9. Write `lane.last_updated_at`.
  10. Insert exactly one event (C-06 payload, checked with `EventPayload.parse`). All timestamps come from one `ctx.clock()` read.

  Positions are `COALESCE(MAX(position), -1) + 1` while holding the lane lock, which serializes the append race. `item.move` to the item's current stage re-appends it to the end of that column (version +1, one event).
- Tests to write first: a table-driven AC matrix and GC-05/06/07 at core level, on a small in-test fixture (Harbor: Ana lead, Kenji, Amara; Internal Tools: Priya; Status Agent). Every failure path snapshot-compares `item`, `lane` and `event` before and after. An atomicity test adds a test-only trigger that makes the event insert raise, then checks for `INTERNAL` and no state change. Concurrency: `Promise.all` on PGlite, plus a real-Postgres race test gated on `TEST_DATABASE_URL`. Clock: frozen injected clock, asserting `updatedAt = lastUpdatedAt = occurredAt`. Also a doneAt-derivability check on the payloads.
- Plan review needed: yes → reviewed by: reviewer, APPROVE (`reports/T-004-review.md`)
