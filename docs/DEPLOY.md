# Deploy: hosted demo (Vercel Hobby + Neon Free, Frankfurt)

D-027 · SPEC §5 v1.3 · T-015. **Andrei does every step here.** Agents only prepare the repo.

```
browser ──HTTPS──> Vercel (fra1): static apps/web/dist  +  /api/* → api/index.ts (Node function)
                                                              │ pooled URL (-pooler, PgBouncer)
                                                              ▼
                                                  Neon (aws-eu-central-1), project company-graph-demo
```

Rules for every command below:
- Put each URL **inline on the command**. Never `export DATABASE_URL`: a stale shell variable must not point at the wrong DB.
- `db:migrate` and `demo:reset` use the **direct** (non-pooled) URL. A `-pooler` host is refused. A non-local host needs `DEMO_RESET_CONFIRM_HOST=<exact hostname>`.
- Never paste URLs, secrets or the passcode into reports, PRs or chat. Paste pass/fail summaries only.
- Inline values are saved in shell history. Start each such command with a space (zsh: `setopt HIST_IGNORE_SPACE`; bash: `HISTCONTROL=ignorespace`), or clear the lines from history afterwards.
- The URL must name its host directly: no `?host=`/`?hostaddr=` parameter and no empty host (PGHOST). The guard refuses them.

## 1. Prerequisites
Node ≥ 22.12, `npm ci` on `main`, access to the GitHub repo, and a password manager.

## 2. Neon
1. Create a Neon account and a project `company-graph-demo` in region **`aws-eu-central-1`** (Frankfurt). It holds only the demo.
2. From Neon → Connect, copy the **direct** URL and the **pooled** URL into the password manager.

## 3. Real-Postgres gate (branch `pg-gate`)
1. In Neon, create a branch `pg-gate` and copy its **direct** URL.
2. Run (hostname = the host part of the pg-gate URL):
   ```bash
   TEST_DATABASE_URL=<pg-gate direct url> npm test -w packages/core -- ontology.postgres
   TEST_DATABASE_URL=<pg-gate direct url> npm test -w packages/core -- actions.postgres
   TEST_DATABASE_URL=<pg-gate direct url> npm test -w apps/api -- routes.postgres
   DEMO_RESET_CONFIRM_HOST=<pg-gate host> DATABASE_URL=<pg-gate direct url> npm run db:migrate -w packages/core
   DEMO_RESET_CONFIRM_HOST=<pg-gate host> DEMO_MODE=true DATABASE_URL=<pg-gate direct url> npm run demo:reset
   DEMO_RESET_CONFIRM_HOST=<pg-gate host> DEMO_MODE=true DATABASE_URL=<pg-gate direct url> npm run demo:reset
   ```
   Expected: each real-PG `describe` **passed, not skipped**. Both resets exit 0 and print one token.
3. Record the summaries in the T-015 PR, then delete the `pg-gate` branch.

## 4. Migrate and seed the main branch (direct URL)
```bash
DEMO_RESET_CONFIRM_HOST=<main direct host> DATABASE_URL=<main direct url> npm run db:migrate -w packages/core
DEMO_RESET_CONFIRM_HOST=<main direct host> DEMO_MODE=true DATABASE_URL=<main direct url> npm run demo:reset
```
Check the `demo:reset target: host=… db=…` line. Store the printed agent token in the password manager.

## 5. Generate secrets (locally, never committed)
- `SESSION_SECRET`: `openssl rand -base64 48`. It must not contain `fake-`.
- `DEMO_PASSCODE`: at least 20 characters (startup refuses shorter ones). For example `openssl rand -base64 18`, or 5 random words.

## 6. Vercel
1. Create a Vercel account and import the GitHub repo. Root directory = repo root. Framework preset = Other. `vercel.json` drives install, build, output, rewrites and region **`fra1`**.
2. Env vars, **Production scope only**, marked Sensitive:
   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Neon **pooled** URL |
   | `SESSION_SECRET` | from step 5 |
   | `DEMO_MODE` | `true` |
   | `DEMO_PASSCODE` | from step 5 |
   Never set `CG_LOCAL_DEV` in any scope.
3. Do **not** use the Neon ↔ Vercel integration for previews (it would give previews a DB). Previews have no env vars, so their API fails closed with 500.
4. Keep Deployment Protection on for previews.
5. The first deploy right after import runs before the env vars exist and its API returns 500. Set the env vars, then Redeploy.

## 7. Before sharing the URL
Read the Vercel Hobby terms (vercel.com/docs/plans/hobby and vercel.com/legal/terms) and confirm a private, non-commercial demo fits. If not, move to Pro before sharing.

## 8. Deploy and check
1. Deploy production (push to `main`, or Redeploy in the dashboard).
2. `curl https://<project>.vercel.app/api/health` → `{"ok":true}`.
3. Smoke (passcode inline, never exported; list reporter, no trace/video/screenshots):
   ```bash
   BASE_URL=https://<project>.vercel.app SMOKE_PASSCODE=<passcode> npm run test:e2e -- smoke
   ```
4. Reset for a pristine demo (the smoke leaves two events): rerun the `demo:reset` command from step 4.

## 9. Operating
- **Rotate the passcode per audience:** change `DEMO_PASSCODE` in Vercel, redeploy, share the new one out of band.
- **Revoke all sessions:** rotate `SESSION_SECRET`, redeploy.
- Logs: Vercel → Functions logs show one JSON line per request, never secrets. An init failure logs only `serverless init failed: <ErrorName>`.
- The first request after Neon idles is slow (compute resume).

## 10. Rollback
- App: Vercel → Deployments → Instant Rollback to the previous production deployment.
- Data: rerun `demo:reset` (step 4). Migrations are forward-only, so a rollback across a migration means reset.

## 11. Teardown
1. Remove the Vercel env vars, then delete the Vercel project.
2. Delete the Neon project.
3. Delete the agent token and the password-manager entries. Revoke Vercel's GitHub access if no longer needed.
