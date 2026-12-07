# T-015 implementation report (round 2: plan fixes + build)

- Agent: implementer · Branch: t015-deploy-vercel-neon · Date: 2026-12-07
- Status: plan ready (no config or code written; awaiting plan review + security review)

All platform facts marked **to verify** come from memory. I had no web access, so check each one against the named page before relying on it.

## Plan

### 1. Hosting shape
- **One Vercel project at the repo root**, framework preset "Other". `vercel.json` holds everything, so the dashboard has nothing to configure by hand:
  - `buildCommand`: `npm run build -w packages/core && npm run build -w apps/web`; `outputDirectory`: `apps/web/dist`; `installCommand`: `npm ci`.
  - `rewrites`: `/api/(.*)` → `/api` (the function), then `/(.*)` → `/index.html` (SPA fallback). Static files are served first.
  - `functions["api/index.ts"]`: Node runtime, `maxDuration` within the Hobby limit (**to verify**). `regions`: the Vercel region closest to the Neon region (**to verify** that Hobby allows choosing it).
  - `headers`: `Cache-Control: no-store` on `/api/(.*)`.
- **Runtime: Node.js serverless function (Fluid compute if it's the default), not Edge.** `postgres.js` needs `node:net` TCP sockets, which Edge doesn't provide. Edge would also force a Neon-only HTTP driver, which breaks D-010.
- **Adapter:** `handle` from `@hono/node-server/vercel` (the package is already a dependency, so nothing new is added). **To verify in the build round:** the subpath exists in the installed version (check `node_modules/@hono/node-server/package.json` exports). Fallback: `export default app` with Vercel's zero-config Hono support. Also **to verify:** the rewritten request keeps the original `/api/...` path in `req.url`. The smoke test catches a mismatch (health would 404).
- **D-010, platform-neutral:** `apps/api/src/serverless.ts` exports `createLazyHandler(env, dbOptions)`. It holds a memoised init promise (`loadAuthConfig` → `openDb` → `createApp`) and returns `app.fetch`. It uses only Hono and Node, with nothing Vercel-specific. `api/index.ts` is about 5 lines: it imports that function and wraps it with the adapter. `main.ts`, `app.ts` and routes stay unchanged.
- **Same origin:** the web client already calls relative `/api/...` (`apps/web/src/api/client.ts`), so `cg_session` (SameSite=Lax) and the `X-CG-CSRF` header keep working without CORS.
- **Build risk to check:** the `@cg/source` export condition is only used by tsx. The function bundle resolves `@cg/core` from `packages/core/dist`, so the build command builds core first. The `verify.sh` structure check might reject a new top-level `api/` directory. If it does, I'll report it and won't touch the check.

### 2. Database
- **Runtime connection: the Neon pooled URL** (the `-pooler` host, PgBouncer in transaction mode). Each warm instance holds one connection. The pooler absorbs bursts of serverless instances.
- **`postgres.js` settings:** `createDb({ url, max, prepare })` gets optional `max` and `prepare` options. The defaults (`max: 5`, prepare on) stay as they are for local use and tests. The serverless entry passes `max: 1, prepare: false`, because named prepared statements break under PgBouncer transaction mode. These are generic Postgres options, not Neon-specific (D-010).
- **Build check:** grep core for session-level features that transaction pooling breaks (`SET` without `LOCAL`, advisory locks, `LISTEN`, temp tables). The `FOR UPDATE` row lock inside a transaction (T-004) is fine.
- **Migrations: a manual step by Andrei, never on a cold start.** The command is `DATABASE_URL=<neon direct URL> npm run db:migrate -w packages/core`. DDL goes over the direct, non-pooled URL. This also avoids the T-003 review note: `migrationsFolder` uses `import.meta.url` and isn't shipped in the function bundle.
- **`demo:reset` on the hosted DB:** `DEMO_MODE=true DATABASE_URL=<neon direct URL> npm run demo:reset`, run from the laptop. Existing guards: it refuses without `DEMO_MODE=true` or `DATABASE_URL`, and it prints `host=… db=…` (no credentials) to stderr. It prints the agent token once to stdout.
  - **Proposed extra guard (Q1, needs Andrei):** when the host isn't `localhost`/`127.0.0.1`, refuse unless `DEMO_RESET_CONFIRM_HOST` equals the URL's hostname exactly. That makes it impossible to wipe a remote DB by accident with a stale shell variable. It adds an env var outside SPEC §5, so it needs a D-entry. Without approval: docs only. Use a dedicated Neon project that holds only the demo, and read the target line.
  - Under its own Neon project, the demo DB never shares a server with anything else, so the worst case is losing fictional seed data, which `demo:reset` rebuilds.

### 3. Secrets and config
| Variable | Where | Value / note |
|---|---|---|
| `DATABASE_URL` | Vercel → Project → Env, **Production only**, Sensitive | Neon **pooled** URL (Neon console → Connect) |
| `SESSION_SECRET` | Vercel, Production only, Sensitive | ≥ 32 random chars Andrei generates locally (e.g. `openssl rand -base64 48`), never containing `fake-` |
| `DEMO_MODE` | Vercel, Production only | `true` |
| `DEMO_PASSCODE` | Vercel, Production only, Sensitive | strong (≥ 20 random chars or 5 random words). It's shared with viewers out of band |
| `STALE_AFTER_DAYS` | optional | unset = code default |
| `CG_LOCAL_DEV` | **NEVER** set in any Vercel scope | The guard ignores it anyway (`VERCEL=1`), but it stays unset for defence in depth |
| `NODE_ENV`, `VERCEL` | set by the platform | not set by hand |
| `CG_API_URL`, `CG_AGENT_TOKEN` | Andrei's laptop only (local stdio MCP, D-013) | optional: point local MCP at the hosted API with the token from `demo:reset` |
| `TEST_DATABASE_URL` | Andrei's shell only, for the real-PG gate | direct URL of a **disposable** Neon branch |
| `SMOKE_PASSCODE` | Andrei's shell only, at smoke run time | same value as `DEMO_PASSCODE` |
| Neon | no app env | Andrei copies the pooled and direct URLs into a password manager |

- **Fail closed on Vercel (confirmed by reading the code):** `VERCEL=1` makes `isLocalDev` false (`auth/config.ts:39`). So a missing or short `SESSION_SECRET`, the example secret, any `fake-` secret, or `DEMO_MODE=true` without a passcode throws `AuthConfigError`, which names the variables but not their values. A missing `DATABASE_URL` throws in `openDb`. In serverless, `createLazyHandler` catches the init error. It logs only the error name and the variable names, then answers **500 `{code:"INTERNAL"}`** with no stack trace on every request until a redeploy. It never falls back to PGlite. A unit test covers this.
- **The agent never sees secret values:** no `.env` or secret is written or read. Docs use placeholders (`<neon-pooled-url>`). Andrei pastes values into the dashboards and his own shell. Smoke runs use Playwright with `trace`, `screenshot` and `video` **off**, because traces record typed text and would capture the passcode.

### 4. Security
- **Secure cookie:** `secureCookies` is true whenever `isLocalDev` is false, which is always the case on Vercel. `*.vercel.app` is HTTPS-only. The smoke test asserts the `Set-Cookie` header has `Secure` and `HttpOnly`.
- **No secrets in the web bundle:** the web build gets no env vars (Vite only exposes `VITE_*`, and none are set). Verified two ways:
  1. `tests/e2e/bundle.spec.ts` (local, in `verify.sh` e2e) reads `apps/web/dist/**` after the build. It asserts there's no `postgres://`, `postgresql://`, `neon.tech`, `DATABASE_URL`, `SESSION_SECRET`, `DEMO_PASSCODE`, or the e2e secret/passcode values.
  2. The smoke spec on hosted fetches `/` and every linked JS/CSS asset. It asserts the same patterns plus the actual `SMOKE_PASSCODE` value.
- **Preview deployments:** env vars live in **Production scope only**. A preview has no `DATABASE_URL` or `SESSION_SECRET`, so its API fails closed with 500 and can never reach the demo DB. Also: keep Vercel Deployment Protection on (Standard: previews need a Vercel login, **to verify**). Optionally, Andrei turns off preview builds for non-`main` branches (Ignored Build Step, **to verify**).
- **Production exposure (Q2):** recommendation: the production URL stays reachable and sits behind the passcode. Viewers have no Vercel accounts, all data is fictional, and the passcode is strong. The alternative is Vercel Authentication on production too.
- **Rate limit on serverless:** the 10 attempts per IP per 10 min counter is in-memory **per instance** (D-024, accepted for R1). With several instances or cold starts, the real limit is 10 × instances, and a cold start resets it. Fluid compute reuses warm instances, which reduces this (**to verify**). It's acceptable for a private demo because the data is fictional and a strong random passcode makes online guessing infeasible even at 10× the rate. `x-real-ip` is trusted only when `VERCEL=1` (already coded). A durable limiter is deferred with the OIDC swap (D-009/D-024). No code change.
- **Session revocation:** rotate `SESSION_SECRET` in Vercel and redeploy. All cookies stop verifying (already documented in `auth/config.ts`).

### 5. Smoke test (`tests/e2e/smoke.spec.ts`)
- **Playwright config:** if `BASE_URL` is set, set `webServer: []` (no local servers, no port 8787), `use.baseURL = BASE_URL`, and keep only one `smoke` project (`testMatch: /smoke\.spec\.ts/`, trace, screenshot and video off, `retries: 0`). If it isn't set, nothing changes: the existing projects get `testIgnore` for `smoke.spec.ts`, and the spec also calls `test.skip(!process.env.BASE_URL)`. The spec also refuses (skips with a message) if `SMOKE_PASSCODE` is missing.
- **Run:** `BASE_URL=https://<project>.vercel.app SMOKE_PASSCODE=<passcode> npm run test:e2e -- smoke`. The ticket's Verify line will gain `SMOKE_PASSCODE`.
- **Steps:**
  1. `GET /api/health` returns 200.
  2. The web app loads. Sign in with the passcode as the fictional person `editing.spec.ts` uses (C-07). Exactly one sign-in attempt, so it stays well under the rate limit. Assert `Set-Cookie` has `Secure` and `HttpOnly`.
  3. The board renders the C-07 lanes.
  4. **GC-01:** owner move of one of their own items `now` → `next`. Assert the UI and the API state.
  5. **Cleanup:** in `finally`, move the item back to its original stage through the API, using the session cookie and `X-CG-CSRF: 1`.
  6. **GC-13:** sign out. Assert the old cookie gets 401 on `/api/session`. Do this after cleanup, because cleanup needs the session.
  7. Check the bundle assets (section 4).
- **Leftovers after a run:** two events and higher item versions. Events are append-only by design, so they can't be cleaned up. Before a live demo, Andrei runs `demo:reset` for a pristine seed (`DEPLOY.md` says so).

### 6. Real-Postgres gate (before any hosted deploy)
On a disposable Neon branch `pg-gate`, with its **direct** URL. The tests create and drop temp databases, so the role needs CREATE DATABASE. Neon's default owner role should have it (**to verify**).
```bash
TEST_DATABASE_URL=<pg-gate direct url> npm test -w packages/core -- ontology.postgres   # T-003 migrations (AC 6)
TEST_DATABASE_URL=<pg-gate direct url> npm test -w packages/core -- actions.postgres    # T-004 race
TEST_DATABASE_URL=<pg-gate direct url> npm test -w apps/api -- routes.postgres          # T-008 HTTP race
DATABASE_URL=<pg-gate direct url> npm run db:migrate -w packages/core                   # T-003 CLI
DEMO_MODE=true DATABASE_URL=<pg-gate direct url> npm run demo:reset                     # T-006, first run
DEMO_MODE=true DATABASE_URL=<pg-gate direct url> npm run demo:reset                     # T-006, rerun resets cleanly
```
- Expected: each test file shows its real-PG `describe` as **passed, not skipped**, and both resets exit 0 and print one token. Andrei pastes the pass/fail summaries, never the URLs, into this report or the PR. Then he deletes the `pg-gate` branch.
- Optional after the build round: rerun `routes.postgres` through the **pooled** URL to prove that `prepare: false` works under transaction pooling. The hosted smoke move also covers this path.

### 7. Free-tier limits (all **to verify**, no numbers given from memory)
| Limit | Why it matters | Source page |
|---|---|---|
| Vercel Hobby function max duration (default and configurable) | sets `maxDuration`; a cold Neon start counts toward it | vercel.com/docs/functions/configuring-functions/duration |
| Vercel Hobby invocations, active CPU and memory per month (Fluid compute) | demo traffic headroom | vercel.com/docs/limits · vercel.com/docs/plans/hobby |
| Vercel Hobby bandwidth / edge requests | static assets | vercel.com/docs/limits |
| Vercel Hobby **non-commercial use** terms | Company Graph is a venture demo; confirm it qualifies (Q3) | vercel.com/docs/plans/hobby · vercel.com/legal/terms |
| Vercel Hobby region choice for functions | colocate with Neon | vercel.com/docs/functions/configuring-functions/region |
| Vercel cold-start behaviour / Fluid instance reuse | latency and rate-limit spread | vercel.com/docs/functions/fluid-compute |
| Neon Free compute auto-suspend (scale to zero) idle timeout and resume latency | first request after idle is slow; set `connect_timeout` sensibly | neon.com/docs/introduction/scale-to-zero |
| Neon Free compute hours / CU per month | always-on isn't possible; demo usage only | neon.com/docs/introduction/plans |
| Neon Free storage per project, branches per project | seed is tiny; `pg-gate` branch | neon.com/docs/introduction/plans |
| Neon pooler max client connections vs direct `max_connections` | serverless fan-out | neon.com/docs/connect/connection-pooling |
| Neon Free point-in-time restore window | rollback options | neon.com/docs/introduction/branch-restore |

The build round copies the checked numbers, with the date checked, into `docs/DEPLOY.md` and one `docs/LEARNINGS.md` entry. Andrei confirms them, because agents have no web access.

### 8. `docs/DEPLOY.md` outline
1. Overview: architecture diagram (browser → Vercel static + `/api` Node function → Neon pooler), and what is manual versus in the repo.
2. Prerequisites: Node ≥ 22.12, `npm ci`, GitHub repo access, password manager.
3. Neon: create the account and a project `company-graph-demo` (pick a region), copy the direct and pooled URLs.
4. Real-PG gate on a `pg-gate` branch (section 6 commands), record the results, delete the branch.
5. Migrate the main branch (direct URL).
6. Seed: `demo:reset` (direct URL), store the agent token.
7. Generate `SESSION_SECRET` and `DEMO_PASSCODE` locally.
8. Vercel: create the account, import the repo, root = repo root, preset Other, Node version, confirm `vercel.json` drives the build.
9. Vercel env vars (section 3 table): Production scope only, Sensitive, never `CG_LOCAL_DEV`.
10. Deployment Protection and preview settings, plus the function region.
11. Deploy production, then `curl https://<project>.vercel.app/api/health`.
12. Smoke run (section 5), then `demo:reset` for a pristine demo.
13. Operating: rotate `SESSION_SECRET` (revoke all sessions), change the passcode, read function logs (structured request lines, no secrets), cold-start expectations.
14. **Rollback:** Vercel Instant Rollback to the previous production deployment. The DB is restored with `demo:reset`, or Neon branch restore within the free window (**to verify**). Schema migrations are forward-only, so a rollback across a migration means reset.
15. **Teardown:** remove the Vercel env vars → delete the Vercel project → delete the Neon project. Delete the local agent token and the password-manager entries. Revoke the GitHub app access if it's no longer needed.

### 9. Split of work and order
| # | Who | Step |
|---|---|---|
| 1 | reviewer + security reviewer | review this plan; Andrei answers Q1–Q4 |
| 2 | Andrei | Neon account + project; run the real-PG gate (§6) on `pg-gate`, share the summaries. Can run in parallel with step 3 |
| 3 | implementer (build round) | files below; `scripts/verify.sh` green; smoke skipped locally |
| 4 | reviewer / security / tester | review the build; merge |
| 5 | Andrei | DEPLOY.md steps 5–12: migrate, seed, secrets, Vercel project + env, protection, deploy, smoke run with `BASE_URL` |
| 6 | Andrei + tester | smoke result into `reports/T-015-test.md`; free-tier numbers confirmed |

**Agent files in the build round (10, plus 2 if Q1 is approved):**
1. `vercel.json`
2. `api/index.ts`
3. `apps/api/src/serverless.ts`
4. `apps/api/src/serverless.test.ts`
5. `packages/core/src/db/client.ts`, plus its test
6. `apps/api/src/db.ts`
7. `tests/e2e/smoke.spec.ts`
8. `tests/e2e/bundle.spec.ts`
9. `playwright.config.ts`
10. `docs/DEPLOY.md`
11. Root `tsconfig.json`/eslint include for `api/`, only if needed.
12. `docs/LEARNINGS.md` entry. Q1 adds `packages/core/src/seed/reset.ts` and its test.

**Andrei-only steps: 15** (DEPLOY.md §3–§12 broken into actions: Neon account, Neon project, pg-gate branch + 6 gate commands, delete branch, migrate, seed, generate secrets, Vercel account/import, env vars, protection/preview, region, deploy, health check, smoke run, final `demo:reset`).

New dependencies: none planned (`@hono/node-server` is already installed). The `vercel` CLI isn't needed, because Andrei deploys through Git integration and the dashboard.

### Open questions for Andrei
- **Q1:** Add the `DEMO_RESET_CONFIRM_HOST` guard for non-local `demo:reset`? It's a new env var, so it needs a D-entry and SPEC §5. Recommended: yes.
- **Q2:** Is the production URL public behind the passcode (recommended), or behind Vercel Authentication too?
- **Q3:** Does a venture demo fit Vercel Hobby's non-commercial terms? Check them, or plan for Pro.
- **Q4:** Which Neon and Vercel region (closest to Andrei and the viewers)?

## Round 2 changes (build; answers in D-027, SPEC v1.3 §5)
- **Review blocker (sign-out):** the smoke no longer replays a cookie. After `DELETE /api/session` (204) it asserts the browser has no `cg_session` cookie and its next `GET /api/session` gets 401. A new hosted test covers GC-13 steps 1–2: no session → 401, and one wrong passcode → 401 with no session cookie set.
- **M1:** strict mode refuses `DEMO_PASSCODE` < 20 chars (`MIN_DEMO_PASSCODE_LENGTH`), with a test. The local e2e passcode is unaffected (local dev). One strict fixture (`auth.config.test.ts` PASS, 18 chars) was lengthened. `test-fixture.ts` (21) was already fine.
- **M2:** only boolean checks against the passcode. `BASE_URL` mode uses the list reporter, `trace`/`video`/`screenshot` off, `retries: 0`. The smoke spec is `test.skip` without `BASE_URL`, and CI never sets it.
- **Guard (Q1 yes):** `checkTargetHost` in `packages/core/src/db/target-guard.ts` is used by `demo:reset` (before connecting) and `db:migrate`. Local → allowed. Remote → only with an exact `DEMO_RESET_CONFIRM_HOST`. `-pooler` → always refused.
- **Region (Q4):** `fra1` in `vercel.json`; Neon `aws-eu-central-1` in DEPLOY.md. **Q2:** passcode only. **Q3:** a step to read the Hobby terms before sharing.
- **Non-blocking items taken:** failed init isn't cached (retried next request, tested). The smoke move-back reads the current version first. `.vercel/` gitignored. `build.sourcemap: false` made explicit (already the Vite default). The pooler-rerun claim is dropped (see Open issues).
- **Plan changes:** there's no `@hono/node-server/vercel` export in 2.1.11, and `hono/vercel` is deprecated. `api/index.ts` exports web-standard `GET`/`POST`/… handlers that Vercel's Node runtime calls with a `Request`, so no adapter is needed. The local `bundle.spec.ts` was dropped to save budget. The bundle check runs in the hosted smoke only (follow-up below).

## Done
- Thin Vercel entry plus `vercel.json`. A platform-neutral lazy handler that fails closed with a C-02 `INTERNAL` body and logs only the error name.
- `createDb` gets `max`/`prepare` options, with a unit test. `openDb` passes them through.
- The passcode-length rule. The reset/migrate host guard.
- The hosted smoke: health, GC-13 1–2, sign-in with Secure + HttpOnly checks, GC-01 move and restore, sign-out, and the bundle secret scan.
- `docs/DEPLOY.md`.

## Files changed
`api/index.ts` (new), `vercel.json` (new), `apps/api/src/serverless.ts` + `.test.ts` (new), `apps/api/src/db.ts`, `apps/api/src/auth/config.ts`, `apps/api/src/auth/auth.config.test.ts`, `packages/core/src/db/client.ts`, `packages/core/src/db/index.ts`, `packages/core/src/db/migrate.ts`, `packages/core/src/db/target-guard.ts` + `.test.ts` (new), `packages/core/src/seed/reset.ts`, `packages/core/src/seed/seed.test.ts` (fixture: confirm host only), `playwright.config.ts`, `tests/e2e/smoke.spec.ts` (replaces the T-002 placeholder), `tsconfig.json` (include `api/`), `apps/web/vite.config.ts`, `.gitignore`, `docs/DEPLOY.md` (new), `docs/LEARNINGS.md` (L-028), `tickets/T-015-deploy-vercel-neon.md` (Verify line).

## Interfaces created or changed
`createDb({ url, max?, prepare? })`, `postgresClientOptions()`, `PostgresOptions` (exported from `@cg/core/db`). `openDb(env, log?, dbOptions?)`. `createLazyHandler(env, dbOptions, deps?)`. `checkTargetHost(command, url, env)`. `MIN_DEMO_PASSCODE_LENGTH = 20`.

## Deviations from spec
None. SPEC v1.3 §5 already covers the guard and the passcode length.

## Self-verification
| Check | Command | Result |
|---|---|---|
| verify.sh | `scripts/verify.sh` | **verify: OK**: typecheck, lint, Prettier, all unit suites, build, e2e 40 passed / 4 skipped (smoke). First run failed Prettier on 5 files; fixed with `prettier --write` |
| core | `npm test -w packages/core` (inside verify) | 21 files, 161 passed / 2 skipped (real-PG) |
| api | `npm test -w apps/api` (inside verify) | 17 files passed / 1 skipped; 102 passed / 1 skipped |
| smoke without BASE_URL | inside verify's e2e run | all 4 smoke tests reported skipped (`-`). I didn't run `npm run test:e2e -- smoke` separately: same config and spec, and budget was tight |
| Tests added | | 14 new cases: 1 passcode-length, 6+3 guard (checkTargetHost + runDemoReset), 2 postgres options, 3 serverless |

## Open issues
- `prepare: false` under the Neon transaction pooler is **covered by the hosted smoke only** (the GC-01 move goes through the pooled URL).
- The real-PG gate (DEPLOY.md §3) and every free-tier number/platform behaviour are still for Andrei to verify. That includes `maxDuration: 10` on Hobby, Vercel web-standard exports on the Node runtime, and rewrite path preservation (the smoke health check catches a mismatch).
- Follow-ups: a local `bundle.spec.ts` scan in verify, security headers (CSP, frame-ancestors), a startup warning when `CG_LOCAL_DEV` is set on a deployed host.

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)
- L-028: the adapter export was assumed from memory. Tightening the passcode rule and adding the guard broke two existing fixtures. Fixed without weakening assertions.

## Cost
- see ledger
