# CLAUDE.md: rules for every agent in this repo

Keep this file short. Every line costs attention. Rules that a hook or test enforces get removed from here.

## What this repo is
Company Graph v1 and the agent system that builds it. The process is in `docs/WORKFLOW.md`. Read it if your brief doesn't tell you exactly what to do.

## Commands
- Setup: `npm ci`, then once `npx playwright install chromium`.
- Verify everything: `scripts/verify.sh` (structure → secrets → protected paths → typecheck → lint → test → build → e2e).
- Test one workspace: `npm test -w apps/api` (or `packages/core`, `apps/mcp`). E2E alone: `npm run test:e2e` (builds web first).
- Run locally: `CG_LOCAL_DEV=1 SESSION_SECRET=<any 32+ chars> DEMO_MODE=true DEMO_PASSCODE=<any> npm run dev -w apps/api` (http://127.0.0.1:8787/api/health; `CG_LOCAL_DEV=1` opts into in-memory PGlite seeded with the C-07 demo (agent token printed once) + non-Secure cookie, never set it on a deployed host; with `DATABASE_URL` set, run `DEMO_MODE=true npm run demo:reset` to recreate and seed it), `npm run dev -w apps/web`, `npm run dev -w apps/mcp` (stdio).

## Before you start
- Read your brief, your ticket in `tickets/`, and the `docs/SPEC.md` sections it points to. Read more only if you need it.
- `docs/SPEC.md` is the source of truth. If the code and the spec disagree, stop and report it. Don't guess.

## While you work
- Plan before code. Write your plan in your report before editing files.
- Verify after every meaningful change with `scripts/verify.sh` plus your ticket's own Verify steps. Never report a check as passing unless you ran it and saw it pass.
- Stay inside your ticket. No unrelated refactors, renames or "while I was here" changes.
- Work only on your assigned branch or worktree.

## Never
- Edit `evals/golden/`, `docs/VISION.md`, or `TASKS.md` (coordinator only).
- Change `docs/SPEC.md` silently. Deviations go in your report under "Deviations from spec".
- Weaken, skip or delete a test to make it pass.
- Use real client data, real people's names or real project names. Fictional data only.
- Read or write secrets, `.env` files, or production credentials.

## When you finish
- Write your report in `reports/` using the template in `reports/_templates/`.
- Log any mistake you made and fixed in `docs/LEARNINGS.md` (one entry).
- Return a short summary: status, checks run with results, report path, branch.
