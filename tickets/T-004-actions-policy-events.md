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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
