# G5 acceptance test: facilitator script (SPEC §8 steps 1–3)

Run by Andrei with **at least 3 viewers who did not build the product**. All data is fictional (C-07 seed). Have a stopwatch and the results table below ready.

## Before you start
- Seed the demo: `DEMO_MODE=true npm run demo:reset` (or local dev, see `CLAUDE.md`). Check the board shows Lucas as "Stale".
- Make a viewer copy of `slack-baseline.md` with the **"FACILITATOR ONLY: answer key"** section removed. Keep the full file for yourself.
- Print or show the 3 questions on a card:
  1. What did **Kenji** finish in Phase 1?
  2. What is everyone working on right now?
  3. What is planned next for Phase 2, and by whom?

## Step 1 · Baseline (Slack export)
1. Say: *"This is a week of Slack and standup notes from a fictional team. Answer the 3 questions on the card, out loud. I'll time you. You can ask me anything, but I'll count each question you ask."*
2. Hand over the viewer copy and the card. **Start** the timer when the export and the card are both in front of them.
3. **Stop** the timer when they finish saying answer 3. Don't correct them while they work.
4. Score each answer against the answer key: correct only if complete and with nothing extra (for example, "Backfill 2025 shipments" in Q1 is wrong; Q3 must not give Lucas a Phase 2 item).
   - **Q2 is correct if it names all 4 current (Now) items with their owners (GC-02).** Saying that Lucas is stale is not required and not penalised; record it in Notes.

## Step 2 · Product (board)
1. **Prefer a different viewer** from step 1 (someone who has not seen the answers). If you reuse the step 1 viewer, mark the row **"same"**; do not use same-viewer rows alone as evidence for the < 60 s target, and report same-viewer and different-viewer rows separately.
2. Sign them in as **Ana Ríos** with the demo passcode, board open, no explanation of the UI.
3. Say: *"Same 3 questions, using this screen."* **Start** the timer when the board is visible and the card is in front of them; **stop** it when they finish saying answer 3 (same as step 1). Score and count questions exactly as in step 1.
4. **Target:** < 60 s total, 3/3 correct, 0 questions to anyone.

## Step 3 · Owner update
1. Sign out, sign in as **Kenji Sato**.
2. Say: *"Add an item called 'Validate berth IDs' to Phase 2, Next, then move it to Now."* Start the timer at "go"; stop when the moved item shows on the board.
3. **Target:** < 30 s, no help.
4. Run `DEMO_MODE=true npm run demo:reset` before the next viewer.

## Record (one row per viewer and step)
| Viewer (alias) | Step | Same/different viewer | Time (s) | Q1 | Q2 | Q3 | Questions asked | Notes (where they hesitated) |
|---|---|---|---|---|---|---|---|---|
| | 1 baseline | n/a | | ✓/✗ | ✓/✗ | ✓/✗ | | |
| | 2 product | | | ✓/✗ | ✓/✗ | ✓/✗ | | |
| | 3 owner update | n/a | | n/a | n/a | n/a | | |

Use aliases only (no real names). Copy the results to `ledger/metrics.md` and the release report (§8 step 5). Measure the baseline; don't assume it's slow.

**The baseline is a lower bound.** The export is deliberately short and tidy (about 1 week, ~41 messages plus a standup table that is close to a ready-made summary). A real team's channel is much longer and messier, so a real baseline time would likely be longer. Don't read a fast baseline as "Slack is fast enough".

## Pass
Every viewer: product step < 60 s, 3/3, 0 questions; owner update < 30 s. Report the baseline time and accuracy next to it for the comparison (BUSINESS §5), with same-viewer and different-viewer product rows reported separately.
