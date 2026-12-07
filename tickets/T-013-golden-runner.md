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
- Files to touch: new `tests/golden/{runner.ts,run.ts,runner.test.ts,vitest.config.ts,fixtures/**}`; root `package.json` (`test:golden`, root `test` also runs the runner self-tests); root `tsconfig.json` include (so lint/typecheck cover the runner); `scripts/verify.sh` (golden step after e2e); test titles only (`runDemoReset` describe gets `GC-14`).
- Approach: convention = a golden test is any Vitest or Playwright test whose full name (describe chain + title) contains `GC-NN` as a token. `run.ts` lists `GC-NN-*.md` in the golden dir (`--golden-dir` / `CG_GOLDEN_DIR`, default `evals/golden`, read only), optional `GC-NN` args filter cases, then runs `vitest run -t <regex> --reporter=json` in packages/core, apps/api, apps/mcp and `playwright test --grep <regex> --reporter=json` (one Playwright run, never parallel). Verdict from the JSON reports: a case passes only if ≥1 matching test **passed** and none failed; zero passed → `GC-NN has no test`; any non-zero exit without a JSON failure also fails. `--from-reports <dir>` evaluates existing JSON reports without running (self-tests, and the cheaper option if the step is slow).
- Tests to write first: `tests/golden/runner.test.ts` against a fixture golden dir with a fake `GC-99` and fixture JSON reports: no test → "GC-99 has no test"; only skipped → no test; failing → failure; passing (Vitest and Playwright) → pass; case filter.
- Plan review needed: no (medium risk) → reviewed by: n/a
