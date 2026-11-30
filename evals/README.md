# Evals

## `golden/`: the protected definition of "done"
- 5–20 cases per release that must pass. Each case: input/setup, steps, expected result, and which story it proves.
- **Andrei edits this folder by hand. Agents are blocked from editing it** (`.claude/settings.json`). Agents may *propose* cases in `docs/SPEC.md` §6.
- If a golden case is wrong, the fix is a decision by Andrei, logged in `docs/DECISIONS.md`. Never a silent edit.

## Case format (`golden/GC-NN-<slug>.md`)
```
# GC-NN: <title>
- Proves: US-NN
- Setup: (fictional data)
- Steps:
- Expected:
- How to run: (command or manual steps)
```

## `agent/`: scored agent evals (non-blocking)
- LLM agent answers vary and cost tokens, so they are **not** in `verify.sh`. They run on demand (`npm run eval:agent`) before demos and G5.
- Each case: question, `must_include`, `must_not_include`, optional judge rubric. Graded by tool check + fact check (deterministic) + LLM judge; each case runs 5 times with thresholds set in `docs/SPEC.md` §7.
- Andrei owns these cases like the golden set. Results go to `reports/eval-agent-YYYY-MM-DD.md` and `ledger/costs.csv`.

## Later
- Golden runner wired into `scripts/verify.sh` (with the post-G2 scaffold).
- Evals for the agent system itself (e.g. does the reviewer catch a planted bug?).
