# T-016 test report (round 1)

- Agent: tester · Branch tested: t016-slack-baseline · Commit: see git log · Date: 2026-12-07
- Verdict: PASS

## Viewer answers (read above the answer key only)
- **Q1 Kenji finished in Phase 1:** Ingest shipment feed (D-5, d04/s05); Build data quality checks (D-2, d11/s02). Backfill is still running. → matches GC-01.
- **Q2 Now:** Ana drafting the Phase 2 plan with the customer (o14, s00); Kenji backfilling 2025 shipments (d12, d15); Amara designing the berth planning screen (d10, s00); Lucas on the time zone bug, still in progress (o13), no update for 5 days so stale. → matches GC-02.
- **Q3 Next for Phase 2:** Ana runs the Phase 2 kickoff (o14); Amara runs a usability test with two operators (d13); Kenji exposes a shipments API (d15); nothing for Lucas. → matches GC-03.

Ambiguities and notes (none change the answers):
- Ana's o16 and s00 (D0) are messages after her "last update" (o14, D-1). They restate Now and add no item change, so they are consistent with the seed.
- Lucas's r04 (D-5 08:40, "found one, never mind") is chatter. His last status is o09/s05 on D-5. The key cites r04 as a last-activity pointer. That is acceptable but loose.
- README scoring does not say whether Q2 needs "Lucas is stale" to count as correct. The key says his status is stale. The facilitator must decide, so state it in the README.

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| 1. ~1 week of fictional messages holding all C-07 facts, scattered; Lucas silent 5 days | PASS | Read the file. Offsets match `fixture.ts` STEPS: Ana contract start D-7 (o04) and done D-6 (o07); Phase 2 plan D-3 (o10); kickoff D-1 (o14). Kenji ingest start D-7 (d01), done D-5 (d04); DQ start D-4 (d05), done D-2 (d11); backfill D-1 (d12); API D0 (d15). Amara model start D-6 (d02), done D-4 (d09, after the d06/d08 correction); screen D-3 (d10); usability D-1 (d13). Lucas workspace D-9 and done D-8 (o02/o03); time zone bug D-5 (o09); standup "no update" D-4..D0. Phases are P1 "Data foundation" and P2 "Operator app" (o01). No message contradicts `fixture.ts`. |
| 2. Answer key at the end, under a hideable heading, maps each question to messages | PASS | "FACILITATOR ONLY: answer key" is the last H2, below a `---` rule. Q1–Q3 values match GC-01/02/03 and the cited IDs exist and say what is claimed. The viewer part has no leakage. |
| 3. Fictional only | PASS | Grep for Priya, Internal Tools, Palantir, Foundry, Acme and Slack Technologies found no matches in `evals/acceptance`. Names are Meridian Labs, Ana, Kenji, Amara, Lucas. URLs use example.com and example.org. |
| 4. README covers §8 steps 1–3 | PASS | `README.md` has Step 1 baseline, Step 2 product (same or different viewer noted), Step 3 owner update as Kenji. It also has timing, scoring, a record table, and targets (<60 s, 3/3, 0 questions; <30 s). Minor gap noted above about Q2 staleness scoring. |

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| none named by the ticket | n/a | The baseline was compared with GC-01/02/03 content via the answer key. |

## Regression
- `scripts/verify.sh` result: `verify: OK`, exit 0. Typecheck, lint and prettier clean. Unit tests: core 148 passed (2 skipped), api 98 passed (1 skipped), mcp 41, web 19, eval-agent 49. Build ok. e2e 26/26 passed.

## Failures for the implementer
none

## Cost
- see ledger
