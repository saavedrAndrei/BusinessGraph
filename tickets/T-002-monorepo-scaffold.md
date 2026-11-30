# T-002: Monorepo scaffold, real verify.sh and CI

| Field | Value |
|---|---|
| Story | all (foundation) |
| Contracts | ARCHITECTURE §2, §7, §8 |
| Depends on | T-001 |
| Risk | high (many files, sets conventions) |
| Security-relevant | no |
| Budget | $10 · max 3 rounds |
| Branch | t002-monorepo-scaffold |

## Goal
The repo becomes an npm-workspaces TypeScript monorepo (`packages/core`, `apps/api`, `apps/web`, `apps/mcp`) where one command proves health, locally and in CI.

## Acceptance criteria
- [ ] Workspaces exist per ARCHITECTURE §7 with strict `tsconfig`, ESLint and Prettier shared config; current stable versions pinned in `package.json` (exact versions, verified against the registry at scaffold time).
- [ ] Root scripts: `typecheck`, `lint`, `test`, `build`, `test:e2e` (Playwright installed, one placeholder spec that opens the web app's root page).
- [ ] `apps/api` serves `GET /api/health` → `{ ok: true }`; `apps/web` renders a placeholder page; `apps/mcp` starts over stdio and lists zero tools.
- [ ] `scripts/verify.sh` runs structure, secrets, typecheck, lint, test, build, e2e in order and fails on the first error.
- [ ] `.github/workflows/verify.yml` runs `scripts/verify.sh` on pull requests to `main`.
- [ ] `CLAUDE.md` gains a short Commands section (verify, test one workspace, run locally).
- [ ] `.env.example` lists every variable from SPEC §5 with fake values; `.env` stays ignored.

## Golden cases that must pass
- none (harness only)

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
npm ci && scripts/verify.sh
npm run dev -w apps/api & curl -s localhost:PORT/api/health
```

## Out of scope
- Database, schema, auth or any product feature
- Vercel/Neon setup (T-015)

## Plan (written by the implementer before coding)
Full plan with versions, scripts, risks: `reports/T-002-impl.md` (round 1, PLAN ONLY). Summary:

- Files to touch: root `package.json`, `package-lock.json`, `.nvmrc`, `tsconfig.base.json`, `tsconfig.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `playwright.config.ts`, `.env.example`, `.gitignore`, `scripts/verify.sh`, `.github/workflows/verify.yml`, `CLAUDE.md` (Commands section only); `packages/core/**`, `apps/api/**`, `apps/web/**`, `apps/mcp/**`, `tests/e2e/smoke.spec.ts`. Remove `src/.gitkeep` (empty placeholder replaced by workspaces).
- Approach: npm workspaces `@cg/core`, `@cg/api`, `@cg/mcp`, `@cg/web`. One strict `tsconfig.base.json`. Workspaces import `@cg/core` through its `exports` map: a custom `@cg/source` condition points at `src/*.ts` (used by `tsc --noEmit`, Vitest, Vite, tsx dev), the default condition points at `dist/*.js` + `.d.ts` (used by production builds and `node dist/...`). Later tickets add subpaths to the same map; nothing gets rewired. Root scripts fan out with `--workspaces --if-present`; `build` runs core first. `verify.sh` keeps its three existing checks, then runs typecheck → lint → test → build → e2e under `set -e`.
- Tests to write first: `packages/core/src/health.test.ts`; `apps/api/src/app.test.ts` (Hono `app.request('/api/health')` → 200 `{ ok: true }`) and `apps/api/src/server.test.ts` (real Node server on port 0 + `fetch`, the curl equivalent); `apps/mcp/src/server.test.ts` (in-process client lists zero tools) and `apps/mcp/src/stdio.test.ts` (spawns the server over stdio, lists zero tools); `tests/e2e/smoke.spec.ts` (Playwright opens `/`, sees the placeholder heading).
- Plan review needed: yes → reviewed by: ____
