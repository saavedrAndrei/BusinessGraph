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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
