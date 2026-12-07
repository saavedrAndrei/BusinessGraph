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
2. Hand over the viewer copy and the card. Start the timer when they start reading.
3. Stop the timer when they finish answer 3. Don't correct them while they work.
4. Score each answer against the answer key: correct only if complete and with nothing extra (for example, "Backfill 2025 shipments" in Q1 is wrong; Q3 must not give Lucas a Phase 2 item).

## Step 2 · Product (board)
1. Use the **same viewer** or a **different one** to avoid learning effects; write down which.
2. Sign them in as **Ana Ríos** with the demo passcode, board open, no explanation of the UI.
3. Say: *"Same 3 questions, using this screen."* Time, score and count questions exactly as in step 1.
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

## Pass
Every viewer: product step < 60 s, 3/3, 0 questions; owner update < 30 s. Report the baseline time and accuracy next to it for the comparison (BUSINESS §5).
