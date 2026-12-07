# T-016: Fictional Slack/standup baseline for the acceptance test

| Field | Value |
|---|---|
| Story | — (G5 acceptance, BUSINESS §5) |
| Contracts | C-07; SPEC §8 |
| Depends on | none |
| Risk | low |
| Security-relevant | no |
| Budget | $3 · max 3 rounds |
| Branch | t016-slack-baseline |

## Goal
A realistic, fictional Slack and standup export carries exactly the C-07 state, so viewers can be timed answering the three questions without the product.

## Acceptance criteria
- [ ] `evals/acceptance/slack-baseline.md`: about one week of fictional channel messages and standup notes for the Harbor Ops Rollout team that contain all C-07 facts, scattered the way real status is (done mentioned, next often implicit, Lucas silent for 5 days).
- [ ] An answer key at the end (hidden under a heading for the facilitator) maps each of the 3 questions to the messages that answer it.
- [ ] Only fictional names from C-07; no real companies or people.
- [ ] `evals/acceptance/README.md` gives the facilitator script for SPEC §8 steps 1–3.

## Golden cases that must pass
- none

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
manual: facilitator checks every C-07 fact appears and the answer key is correct
```

## Out of scope
- Running the acceptance test (Andrei at G5)

## Plan (written by the implementer before coding)
- Files to touch: `evals/acceptance/slack-baseline.md`, `evals/acceptance/README.md`, `reports/T-016-impl.md`, this Plan section.
- Approach: cross-check C-07 against `packages/core/src/seed/fixture.ts` (STEPS offsets) first. Write ~10 days of messages (D−9 … D0, D0 = demo now) across `#harbor-ops`, `#harbor-data`, `#random` plus async standup notes; each seed step becomes a message on its offset day; Lucas's last message on D−5; no Next ever stated for Lucas; Priya excluded (Internal Tools only). Noise + 2 corrections that resolve consistently with C-07. Answer key with GC-01/02/03 values and message IDs. Facilitator README for §8 steps 1–3.
- Tests to write first: none (content only); a fact-coverage table in the report is the check.
- Plan review needed: no → reviewed by: n/a (low risk, content only)
