# T-015: Deploy the demo to Vercel + Neon

| Field | Value |
|---|---|
| Story | US-01..US-09 (hosted) |
| Contracts | D-010; SPEC §5 configuration |
| Depends on | T-012 |
| Risk | high (irreversible-ish, secrets) |
| Security-relevant | yes |
| Budget | $5 · max 3 rounds |
| Branch | t015-deploy-vercel-neon |

## Goal
The demo runs at a private URL on Vercel with Neon Postgres, seeded, behind the passcode.

## Acceptance criteria
- [ ] Andrei creates the Vercel and Neon accounts/projects and enters secrets himself; the agent only prepares config (`vercel.json`, build settings, docs).
- [ ] Web static build + Hono API on Vercel; migrations run against Neon; `demo:reset` documented for the hosted database.
- [ ] Free-tier limits checked and recorded in `docs/LEARNINGS.md` or the report.
- [ ] Smoke test against the hosted URL: health, sign-in, board, one owner move.
- [ ] `docs/DEPLOY.md` lists every manual platform step to reproduce the deployment.

## Golden cases that must pass
- GC-13, GC-01 (smoke on hosted)

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
BASE_URL=<hosted> SMOKE_PASSCODE=<passcode> npm run test:e2e -- smoke
```

## Out of scope
- Custom domain
- Remote MCP

## Plan (written by the implementer before coding)
Full plan with the reasoning: `reports/T-015-impl.md` (round 1, plan only).
- Files to touch (build round): `vercel.json`, `api/index.ts` (thin Vercel entry), `apps/api/src/serverless.ts` + test (lazy, fail-closed init), `packages/core/src/db/client.ts` + test (`max`/`prepare` options, defaults unchanged), `apps/api/src/db.ts` (pass options through), `tests/e2e/smoke.spec.ts`, `tests/e2e/bundle.spec.ts`, `playwright.config.ts`, `docs/DEPLOY.md`, root `tsconfig.json`/eslint include for `api/` if needed. Only if Andrei approves Q1: `packages/core/src/seed/reset.ts` + test (hosted confirm guard).
- Approach: one Vercel project at the repo root. `vite build` output is served statically, and `/api/*` is rewritten to one **Node.js** function (not Edge, because `postgres.js` needs TCP) that wraps the unchanged Hono app through `@hono/node-server/vercel`. Same origin, so the cookie and CSRF need no change. Neon **pooled** URL at runtime with `max: 1, prepare: false`. Migrations and `demo:reset` are manual steps Andrei runs from his laptop against the **direct** URL. They never run on a cold start. Env vars go in the Vercel Production scope only, so previews fail closed with no `DATABASE_URL`.
- Tests to write first: `serverless.test.ts` (with `VERCEL=1`, a missing or weak var gives 500 with a generic body, no values logged, and Secure cookies), `client.test.ts` (options reach postgres.js), `bundle.spec.ts` (built web assets contain no `postgres://`, `DATABASE_URL`, `SESSION_SECRET`, `DEMO_PASSCODE` or test secret values), `smoke.spec.ts` (runs only when `BASE_URL` is set: health → sign-in → board → owner move + restore → sign-out, old cookie rejected).
- Plan review needed: yes (high risk, security-relevant) → reviewed by: ____
