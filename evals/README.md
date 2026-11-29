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

## Later
- Automated eval runner wired into `scripts/verify.sh`.
- Evals for the agent system itself (e.g. does the reviewer catch a planted bug?).
