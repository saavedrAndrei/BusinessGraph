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
BASE_URL=<hosted> npm run test:e2e -- smoke
```

## Out of scope
- Custom domain
- Remote MCP

## Plan (written by the implementer before coding)
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
