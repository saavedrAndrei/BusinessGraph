# T-016 review report (round 1)

- Agent: reviewer (fresh context: read the export, README, SPEC §8 / §6 GC-02, BUSINESS §5, test report) · Mode: content review · Date: 2026-12-07
- Verdict: **CHANGES** (BLOCKERS: 1 scoring rule that decides pass/fail is undefined)

## Summary
The export is fair: fictional, realistically messy (premature "done" d06→d08, wrong guess o12→o13, chatter, a silent teammate) without being artificially hard. If anything it is **easier than real life**: ~41 messages plus a standup table that nearly summarises Q2/Q3, against the hundreds of messages a real week of a 4-person team produces. That favours the baseline, so nobody can call the product's win a straw man. The measurement still needs two scoring fixes before Andrei runs it.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | blocker | evals/acceptance/README.md:17 and slack-baseline.md:88 | Q2 scoring is ambiguous. The key says "his status is stale", but SPEC §6 GC-02 (SPEC.md:261) and AQ-02 define Q2 as the 4 Now items only. With a strict "complete, nothing extra" rule and a 3/3 pass gate, two facilitators could score the same answer differently. | In README step 1.4 add: "Q2 is correct if it names all 4 Now items with owners (GC-02). Mentioning that Lucas is stale is not required and not penalised; record it in Notes." Mark the staleness sentence in the key as "(bonus, not scored)". |
| 2 | major | evals/acceptance/slack-baseline.md:88 | Wrong citation: r04 (D-5 08:40, "found one, never mind") is chatter and is *earlier* than o09 (D-5 11:00), so it is not his last update. | Cite "o09, s05; standup *no update* D-4 to D0" and drop r04. |
| 3 | major | evals/acceptance/README.md:20 | Learning effects: a same viewer already knows the answers when they reach the board, which inflates the product result. SPEC §8 allows it, but the README sentence is garbled ("same or different to avoid learning effects") and gives no default. | Say: "Prefer a different viewer for step 2. If you reuse the viewer, mark the row 'same' and do not use it alone as evidence for the < 60 s target; report same and different rows separately." |
| 4 | minor | evals/acceptance/README.md:22 | Step 2 clock start is implicit. | "Start when the board is visible and the card is shown; stop when answer 3 ends." |
| 5 | minor | evals/acceptance/README.md:38–41 | The baseline is shorter and tidier than a real week (standup table is a ready-made summary). Fine for fairness, but results could be read as "Slack is fast enough". | Add one line: "This export is deliberately short (~1 week, ~40 messages) and conservative; a real channel is longer, so the baseline time is a lower bound." |

## Checks
- [x] Matches the ticket's acceptance criteria: facts align with GC-01/02/03 (verified Q1–Q3 against the export myself; tester confirmed seed offsets)
- [x] Fairness: messy, not rigged; traps are realistic and few; baseline is conservative
- [ ] Scoring fully defined (finding 1); learning-effect handling (finding 3)
- [ ] Answer key citations all correct (finding 2)
- [x] No out-of-scope changes; no tests touched
- [x] Fictional only (Meridian Labs, example.com/.org, no real names)

## Cost
- see ledger
