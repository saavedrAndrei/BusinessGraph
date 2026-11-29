# T-NNN: <title>

| Field | Value |
|---|---|
| Story | US-NN (`docs/SPEC.md` §3) |
| Contracts | C-NN (`docs/SPEC.md` §4) |
| Depends on | T-xxx, or none |
| Risk | low / high (high = data model, auth/permissions, many files, irreversible → plan review before code) |
| Security-relevant | yes / no (yes → security review) |
| Budget | $__ · max 3 rounds |
| Branch | tNNN-<slug> |

## Goal
One or two sentences: what changes for the user when this is done.

## Acceptance criteria
- [ ] Given … when … then …

## Golden cases that must pass
- GC-NN

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
# plus ticket-specific checks, e.g. a test file, an endpoint call, a screenshot of a page
```

## Out of scope
-

## Plan (written by the implementer before coding)
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
