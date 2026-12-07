# T-013 test report (round 1)

- Agent: tester · Branch tested: t013-golden-runner · Commit: 60c6a2e (tested) · Date: 2026-12-07
- Verdict: PASS

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| 1. `test:golden` runs tests per `GC-NN-*.md` against a fresh seeded env | PASS | `npm run test:golden` ×2: 14/14 pass, `golden: OK (14 cases)`, each case has ≥1 passing tagged test. Vitest suites seed C-07 into fresh PGlite with injected `DEMO_NOW`. Playwright starts a new API (`reuseExistingServer: false`) seeded with the real clock, not a frozen one (see Clock). The "clock-frozen" wording is only met for Vitest; Playwright is relative-seeded. Judged acceptable because assertions are seed-relative. |
| 2. Case without test fails with "GC-NN has no test" | PASS | Real `evals/golden/` with fixture reports containing only GC-99: `npm run test:golden -- --from-reports tests/golden/fixtures/reports-pass` → exit 1, 14 lines "GC-NN has no test", `golden: FAILED`. Finer proof: scratchpad reports with GC-01..13 passed and GC-14 only **skipped** → `GC-01..13 pass`, `GC-14 has no test`, `golden: FAILED`, exit 1. Skipped-only counts as no test. Self-test `reports-none` fixture has a passed non-GC test plus a skipped GC-99 test; it asserts `code toBe(1)` and the exact line. |
| 3. `verify.sh` runs `test:golden` after e2e | PASS | `scripts/verify.sh` output order: build → e2e (41 passed) → `verify: golden` → `verify: OK`. |
| 4. Golden files read only | PASS | `tests/golden/*.ts` only calls `readdirSync` on the golden dir (Grep for writeFile, rm, rename, mkdir, unlink: only `rmSync` on its own `os.tmpdir()` dir). `git status --short` after all runs: empty. |

Also (check 3 in the brief): failing tagged test fails the run. The self-test `fails a case when any of its tests failed` asserts `code toBe(1)` and the exact failure line, using the `reports-fail` fixture. A non-zero exit of a sub-run is also converted to a `run error`. I did not run a live failing product test, since I may not change product code.

## Mapping spot-check (tag on a test that actually checks the case)
- GC-04 (Playwright + event log): `editing.spec.ts:82` adds "Validate berth IDs" in Kenji's row (P2, Next), moves Next→Now→Done, asserts "done just now", "updated just now", no Delete control, and `/history` events `['item.create','item.move','item.move']` all by one actor. Matches the Expected lines. ("No other lane changes" is only covered by the core-level GC-04 test, which I did not open.)
- GC-08 (Playwright): `board.spec.ts:95` checks Lucas has "Stale" and "updated 5 days ago", Next shows "Nothing here", and the other three have no Stale badge. Matches.
- GC-11 (API + MCP): `apps/mcp/src/tools.test.ts:137` compares the MCP board with `GET /board` from Ana's session, apart from inlined names and generatedAt. Matches.

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| GC-01..GC-14 | PASS | Runs 1–3 show `pass` for all 14 (e.g. GC-04: core 2, playwright 1; GC-14: core 6). Opened GC-04, GC-08, GC-11 in detail (above); the other 11 not opened by me beyond the pass lines. States such as stale/empty (GC-08), auth (GC-13) and probe (GC-12) are covered by the tests the runner picked up. |

## Clock
Deterministic in practice, with a small flake risk. Playwright seeds relative to `new Date()` and the offsets are fixed: Kenji 1 h, Ana 1 day, Lucas 5 days, with STALE_AFTER_DAYS=3. The "updated 1 hour ago" / "1 day ago" / "5 days ago" texts hold for as long as the run takes less than about 1 hour after seeding, because the UI computes relative to the server's `generatedAt` against a seed taken seconds earlier. The "just now" assertions (GC-04) need the action to land within the UI's just-now window; a very slow machine could flip them. Durations are used, not calendar dates, so midnight and DST don't matter. Residual risk: seeding is on a wall clock; a frozen-clock env var would remove it (the implementer already suggested a follow-up). Observed: 3 full runs plus verify showed no flakes.

## Regression
- `scripts/verify.sh`: `verify: OK`. Typecheck, lint, test (core 148/2 skip, api 98/1 skip, mcp 41, web 29, eval-agent 49, golden self-tests 7), build, e2e 41/41, golden 14/14. Golden step wall time 16 s.
- `npm run test:golden` run 1: 14/14, OK. Run 2: 14/14, OK. Each about 20 s by the log timestamps (core 21:52:35 → Playwright end ≈21:52:50).
- `npm run test:golden -- GC-04`: `GC-04 pass (vitest:packages/core 2, playwright 1)`, `golden: OK (1 cases)`. The Playwright run executed 27 tests (dependency project not filtered by grep; noted in the impl report).
- Note: the impl report says mcp 39 tests; I saw 41 passed. Not a failure.

## Tests added
None. The existing self-tests assert exit codes and exact messages.

## Limits
Headless one-command rule: I couldn't exclude one case with a real run, so the "skipped-only → no test" proof on the real `evals/golden/` dir used a hand-written reports file (`--from-reports`) in the scratchpad. It exercises the real runner logic and the real directory, but not a live test run.

## Failures for the implementer
None.

## Cost
- see ledger
