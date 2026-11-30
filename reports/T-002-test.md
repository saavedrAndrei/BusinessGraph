# T-002 test report (round 2)

- Agent: tester · Branch tested: t002-monorepo-scaffold · Commit: HEAD at test time (no product changes by tester) · Date: 2026-11-30
- Verdict: PASS

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| 1. Workspaces per ARCH §7, strict tsconfig, ESLint/Prettier, exact pins, lockfile | PASS | 4 workspaces in root `package.json`. `tsconfig.base.json` has `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax` and more; all 5 tsconfigs extend it and none sets `strict: false`. Grep for `^ ~ * ranges` in all package.json: only `@cg/core: "*"` (workspace link, allowed). `package-lock.json` tracked (`git ls-files`). `eslint . && prettier --check .` pass inside verify. |
| 2. Root scripts typecheck/lint/test/build/test:e2e | PASS | All five exist in root `package.json` and each ran green inside `scripts/verify.sh`. `npm run test:e2e` run alone after build: 1 passed. |
| 3. API health, web placeholder, MCP zero tools | PASS | `apps/api/src/server.test.ts` (real Node server on port 0 + fetch, 200 `{ok:true}`) passes. Playwright smoke renders web root (passed). `apps/mcp/src/stdio.test.ts` spawns the server over stdio, asserts name `company-graph` and zero tools (passed). I could not run curl; the fetch test replaces it. |
| 4. verify.sh order and fail-fast | PASS | Clean `npm ci && scripts/verify.sh` printed structure → secrets → protected paths → typecheck → lint → test → build → e2e → `verify: OK`. With a type error injected in `packages/core/src/health.ts`: exit 2 at typecheck, no lint/test/build/e2e stages ran. Break restored. |
| 5. verify.yml on PRs to main, runs verify.sh, installs Chromium | PASS | Read file: `on: pull_request: branches: [main]`; steps `npm ci`, `npx playwright install --with-deps chromium`, `bash scripts/verify.sh`. Not executed on GitHub (cannot here). |
| 6. CLAUDE.md Commands section | PASS | `## Commands` at line 8 (setup, verify, test one workspace, run locally). |
| 7. `.env.example` has all 7 SPEC §5 vars, fake values; `.env` ignored | PASS | All 7 present: DATABASE_URL, DEMO_MODE, DEMO_PASSCODE, SESSION_SECRET, STALE_AFTER_DAYS, CG_API_URL, CG_AGENT_TOKEN, all fake. `.gitignore` has `.env`, `.env.*`, `!.env.example`. `git check-ignore` not allowed and I did not create a `.env` (secrets rule), so ignore is verified by rule text only. verify.sh's tracked-.env check passes. |

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| none (harness only) | n/a | Ticket names none. |

## Regression
- `scripts/verify.sh` result: exit 0, `verify: OK` (all 8 stages).

## Notes
- `src/.gitkeep` is still tracked (`git ls-files`); not counted as a failure, Andrei decides.
- No tests added by tester; the implementer's tests cover the behaviors.
- No denied commands.

## Failures for the implementer
none

## Cost
- Model: Sonnet 5.5 · Tokens in/out: see ledger · Cost: see ledger
