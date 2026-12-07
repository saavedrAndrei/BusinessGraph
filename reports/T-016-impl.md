# T-016 implementation report (round 1)

- Agent: implementer · Branch: t016-slack-baseline · Date: 2026-12-07
- Status: done

## Plan
- Files to touch: `evals/acceptance/slack-baseline.md`, `evals/acceptance/README.md`, this report, the ticket's Plan section.
- Approach: cross-check C-07 against `packages/core/src/seed/fixture.ts` (STEPS offsets) first. Write ~10 days of messages (D-9 … D0, D0 = demo now) across `#harbor-ops`, `#harbor-data`, `#random` plus async standup notes; each seed step becomes a message on its offset day; Lucas's last message on D-5; no Next ever stated for Lucas; Priya excluded (C-07 places her only in Internal Tools). Noise + 2 corrections that resolve consistently with C-07. Answer key with GC-01/02/03 values and message IDs. Facilitator README for §8 steps 1–3.
- Tests first: none (content only). The fact-coverage table below is the check.

## Done
- Slack/standup export: 3 channels (41 messages) + a 9-day standup table. Every message has a short ID (`o`, `d`, `r`, `s` prefixes) for the answer key. Dates are relative (`D-n`) because the seed's demo now is the reset time (`seedDemo({ now })`), so absolute dates would drift.
- Scatter: done items appear in passing, Next is implicit ("once it's done I'll…", "after the screen design…"), noise in `#random`, two corrections (o12→o13 Lucas's fix still in progress; d06→d08→d09 Amara's model not done until later that day).
- Lucas: last messages D-5 (o09 11:00, r04 08:40); standup shows *(no update)* D-4…D0; nobody states a next item for him.
- Answer key at the end under "FACILITATOR ONLY", with GC-01/02/03 values, supporting IDs and traps.
- Facilitator README: setup, scripts to say, timing, scoring, record table, targets.

## Files changed
- `evals/acceptance/slack-baseline.md` (new)
- `evals/acceptance/README.md` (new)
- `tickets/T-016-slack-baseline.md` (Plan section)
- `reports/T-016-impl.md` (this file)

## Interfaces created or changed
None.

## Deviations from spec
None. Note: the README's step 3 task ("add 'Validate berth IDs' to Phase 2 Next, move it to Now") is my choice of item, reusing the GC-04 title; SPEC §8 only says "adds + moves one item".

## Fact coverage (self-check)
Seed cross-check source: `packages/core/src/seed/fixture.ts` STEPS (create/done offsets) and PHASES. SPEC C-07 and the seed **match** on every row.

| # | C-07 fact (question) | Seed step | Messages | ✓ |
|---|---|---|---|---|
| 1 | Phase 1 = "Data foundation", Phase 2 = "Operator app" (all) | PHASES p1/p2 | o01 | ✓ |
| 2 | Kenji done P1: Ingest shipment feed, −5 (Q1) | create 7, done 5 | d01 (start D-7), d04 (done D-5), s05 | ✓ |
| 3 | Kenji done P1: Build data quality checks, −2 (Q1) | create 4, done 2 | d05 (start D-4), d11 (done D-2), s02 | ✓ |
| 4 | Kenji Now: Backfill 2025 shipments (P1) (Q1 trap, Q2) | create 1 now | d12 (D-1, "last Phase 1 piece"), d15, s00 | ✓ |
| 5 | Ana Now: Draft Phase 2 plan with customer (P2) (Q2) | create 3 now | o10 (D-3), o14, s03, s00 | ✓ |
| 6 | Amara Now: Design berth planning screen (P2) (Q2) | create 3 now | d10 (D-3, "Phase 2"), s00 | ✓ |
| 7 | Lucas Now: Fix time zone bug in arrival times (P1) (Q2) | create 5 now | o09 (D-5), s05, o13 (still in progress) | ✓ |
| 8 | Ana Next: Run Phase 2 kickoff (P2) (Q3) | create 1 next | o14 (D-1), s01 | ✓ |
| 9 | Amara Next: Usability test with two operators (P2) (Q3) | create 1 next | d13 (D-1), s01 | ✓ |
| 10 | Kenji Next: Expose shipments API for operator app (P2) (Q3) | create 0 next | d15 (D0 09:00 = now − 1 h), s00 | ✓ |
| 11 | Lucas Next: none (Q3) | no step | no message names one | ✓ |
| 12 | Lucas lane last updated −5 → stale (Q2 context, GC-08) | last step at 5 | last Lucas messages D-5; standup *(no update)* D-4…D0 | ✓ |
| 13 | Ana/Amara last updated −1, Kenji −0 (not stale) | last steps 1/1/0 | last status lines o14/d13 (D-1), d15 (D0) | ✓ |
| 14 | Distractor dones: Ana contract −6, Amara vessels −4, Lucas workspace −8 | done 6/4/8 | o07, d09, o03 | ✓ |

Contradiction check: no message says the backfill, Phase 2 plan, berth screen or time zone fix is finished; no message gives Lucas a next item; the two "done" claims that were wrong are corrected in-thread. Priya, Internal Tools and the Status Agent do not appear. All names are C-07 names; links use `example.com` / `example.org`.

## Self-verification
| Check | Command | Result (pasted output summary) |
|---|---|---|
| verify.sh | `scripts/verify.sh` | `verify: OK` (exit 0): typecheck, lint + prettier, unit tests core 148 · api 98 · mcp 39 · web 19 · eval-agent 49 passed, build, e2e 26/26 passed |
| Ticket checks | manual: every C-07 fact appears; answer key correct | 14/14 facts, see table; seed matches C-07 |

## Open issues
- None. Andrei may want to trim the export if baseline viewers take far longer than expected; measure first.

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)
- None.

## Cost
- see ledger

## Round 2 (fix: review CHANGES, `reports/T-016-review.md`)
### Fixed
1. **Blocker, Q2 scoring:** README step 1.4 now says Q2 is correct if it names all 4 Now items with owners (GC-02); saying Lucas is stale is not required, not penalised, and recorded in Notes. The answer key now says the same and marks the staleness line "(Bonus, not scored)".
2. **Citation:** the answer key cites o09, s05 and the standup "no update" D-4 to D0 for Lucas's last update. r04 is removed.
3. **Learning effects:** step 2.1 asks for a different viewer by default. A reused viewer is marked "same", is not used alone as evidence for < 60 s, and same-viewer and different-viewer rows are reported separately (also in Pass).
4. **Timer:** steps 1 and 2 both start when the material (export or board) and the card are in front of the viewer, and stop when they finish saying answer 3.
5. **Lower bound:** the README now states that the baseline is a lower bound (about 1 week, ~41 messages plus a standup table), so a real team's baseline would likely take longer.

No facts in `slack-baseline.md` changed apart from the answer-key citation and the scoring note.

### Self-verification
- `scripts/verify.sh` → **verify: OK** (typecheck, lint/prettier, unit tests in all workspaces, build, e2e 26/26 passed).

### Mistakes and fixes
- Round 1 cited r04, which is chatter and earlier than o09. Fixed. This is a citation slip in content, not a process lesson, so there is no new LEARNINGS entry.
