# T-013: Golden suite runner in verify.sh

| Field | Value |
|---|---|
| Story | all (definition of done) |
| Contracts | SPEC §6; evals/README.md |
| Depends on | T-006, T-009, T-012 |
| Risk | medium |
| Security-relevant | no |
| Budget | $5 · max 3 rounds |
| Branch | t013-golden-runner |

## Goal
Every file in `evals/golden/` maps to an automated test, and `verify.sh` fails if any golden case fails or has no test.

## Acceptance criteria
- [ ] `npm run test:golden` runs one test per `evals/golden/GC-NN-*.md` (Playwright or API-level, as the case says) against a freshly seeded, clock-frozen environment.
- [ ] A golden file without a matching test fails the run with "GC-NN has no test".
- [ ] `verify.sh` runs `test:golden` after e2e.
- [ ] Golden case files are read only; the runner never writes to `evals/golden/`.

## Golden cases that must pass
- GC-01..GC-14 (all)

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm run test:golden
```

## Out of scope
- Editing golden cases (Andrei only)
- Agent eval (T-014)

## Plan (written by the implementer before coding)
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
