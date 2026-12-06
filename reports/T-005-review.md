# T-005 review report (round 1, CODE mode)

- Agent: reviewer (fresh context: ticket, SPEC C-02/C-04/§5, `git diff main...HEAD`, the touched files; impl/test reports read only for their claims) · Date: 2026-12-06
- Plan review (round 1, PLAN mode, APPROVE): see commit `4bd1d3f`.
- Verdict: **NO BLOCKERS** (0 blockers, 1 major, 6 minor)
- `scripts/verify.sh` run by me: **OK** (typecheck, lint, core 31 passed/1 skipped, api 50 passed, mcp 2, build, e2e 1).

## Plan findings 1–7: did they land?
| # | Landed | Evidence |
|---|---|---|
| 1 `kind` vs `actor.kind` | yes | `packages/core/src/auth/types.ts:16-21` TSDoc; `CredentialKind` type |
| 2 Secure on Vercel | yes | `config.ts:37,57`; tests `auth.config.test.ts:46,52` |
| 3 missing `x-real-ip` + `::ffff:` | yes | `client-ip.ts:30-37`, anomaly put on context in `routes.ts:45`; tests `auth.rate-limit.test.ts:86-103` |
| 4 exact allowlist | yes | `middleware.ts:21-26` Set of `"METHOD /path"`; test `auth.middleware.test.ts:78` |
| 5 no logger, reason on context | yes | `middleware.ts:61` `c.set('authFailure', …)`; nothing in `src/auth` logs |
| 6 refuse example secret in prod | yes | `config.ts:40-45`; test `auth.config.test.ts:58` |
| 7 `iat`/`exp` checks | yes | `session.ts:83-84`; test `auth.session.test.ts:170` |

## Contract deviations (as claimed)
- **RATE_LIMITED 429**: `routes.ts:47-50`, with `Retry-After`; tested (`auth.rate-limit.test.ts:22`). The coordinator still has to add `RATE_LIMITED` to the C-02 code table in SPEC.
- **CSRF on `/api/session` writes**: `csrfGuard` runs before auth on all `/api/*` non-safe methods, including the public POST/DELETE; tested (`auth.middleware.test.ts:122`). A Bearer header exempts the request, which is safe because a cross-site page can't set `Authorization` without a preflight.
- **DEMO_MODE gating**: `routes.ts:37,42` return 404 when demo mode is off, and Bearer still works; tested (`auth.session.test.ts:42,54`). Only the exact string `"true"` turns it on (`config.ts:47`).

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | **major** | `apps/api/src/main.ts:9-10` · `CLAUDE.md` "Run locally" | The command `CLAUDE.md` documents, `npm run dev -w apps/api`, no longer starts: it throws on missing `SESSION_SECRET` and then on missing `DATABASE_URL`. Even with Postgres, `main.ts` never runs migrations, so the first query fails on an empty DB. This PR causes the breakage, and every later agent (T-006, T-008, T-010) follows that doc line. I don't rate it a blocker because no contract or security property is affected and production stays fail-closed. Fix it this round anyway; it's ~15 lines. | Extract `export async function openDb(env)` (e.g. `apps/api/src/db.ts`). If `DATABASE_URL` is set, use `createDb({url})` (migrations stay a deploy step, unchanged). Else, if `DEMO_MODE==='true' && NODE_ENV!=='production' && VERCEL!=='1'`, use `createPgliteDb()` + `await handle.migrate()` and print one line: "in-memory PGlite, empty until seeded (T-006)". Else throw (fail closed). Add 3 small tests (url / dev PGlite / prod without url throws). **Yes, update `CLAUDE.md` "Run locally" in this PR**: `SESSION_SECRET=<32+ chars> DEMO_MODE=true DEMO_PASSCODE=<any> npm run dev -w apps/api`, or point at `.env.example` if the dev script loads it. |
| 2 | minor | `apps/api/src/auth/auth.logging.test.ts:49-60` | The console half of the test passes vacuously, because nothing in T-005 writes to the console. The context half (`authFailure === 'invalid'`, undefined on success) is real and worth keeping. The no-secrets guarantee can only be tested once a logger exists. | Keep the test as a regression guard and rename it to say what it proves. Add an explicit T-008 acceptance item: "the request log line for these same requests (good/bad passcode, cookie, good/bad bearer) contains none of the secrets", reusing this test's secret list. |
| 3 | minor | `apps/api/src/app.ts` (no `onError`) | If the DB throws inside `authenticate` or the routes, Hono's default plain-text 500 is returned, not the C-02 `INTERNAL` body. | Hand off to T-008 (shared error handler + logger). No change needed here. |
| 4 | minor | `apps/api/src/auth/middleware.ts:53` | `HEAD /api/health` gets 401: Hono serves HEAD through GET routes, but the allowlist key is `HEAD /api/health`. Harmless (fails closed), but a health probe using HEAD would see 401. | Map `HEAD` → `GET` when building the allowlist key, or document that health checks use GET. |
| 5 | minor | `apps/api/src/auth/test-fixture.ts` · `apps/api/tsconfig.build.json:10` | The test fixture isn't `*.test.ts`, so it compiles into `dist/` and pulls `@cg/core/testing` (PGlite) into the production build output. | Rename it to `test-fixture.test-utils.ts` and add `src/**/test-*.ts` to `exclude`, or move it under `src/__tests__/`. |
| 6 | minor | `packages/core/package.json:17-21` · `docs/LEARNINGS.md:93` | Merge risk with T-004: both branches append an export block at the same spot in `package.json`, and both append to LEARNINGS (L-012 may collide). T-005 doesn't touch `packages/core/src/index.ts`, `src/actions/` or `src/policy/`. Both conflicts are textual and trivial. I couldn't inspect the T-004 branch from here. | Whoever merges second keeps both export blocks and renumbers its LEARNINGS entry. |
| 7 | minor | `apps/api/src/auth/routes.ts:66-69` | `Promise.all` with a sync `matches()` doesn't make the two checks parallel or equal in time. The comment claims timing parity, but the DB lookup dominates either way. Not exploitable: the body is identical and actor IDs are public via `/api/demo/actors`. | Reword the comment ("both checks always run") or drop `Promise.all`. |

## Fit with T-004 / T-006 / T-008
- **T-008**: `c.var.identity` is typed through `AppEnv`, `identity.actor` is the C-01 `Actor` (so `runAction(identity.actor, …)` works directly), and `identity.scopes.includes('write')` gives a route-level scope check. New routes are protected by default (exact allowlist). LEARNINGS L-012 explains how to mount the logger outside `csrfGuard`/`requireAuth` and read `authFailure`/`clientIpAnomaly`. Good.
- **T-006**: `createAgentToken(db, {actorId})` from `@cg/core/auth` returns `{tokenId, token}` once and stores only the SHA-256 hex. It refuses non-agent actors. Good.
- **T-004**: policy receives the same `Actor` object; agent tokens carry only `read`, which gives GC-09 two layers. No overlap in files except finding 6.

## Checks
- [x] Matches the ticket's acceptance criteria and contracts (AC1–AC6, C-04 routes/flags/12 h/constant time/429/Bearer/CSRF; GC-13 API part tested)
- [x] Plan vs. what was built: 3 deviations explained and tested (RATE_LIMITED needs a SPEC C-02 update from the coordinator)
- [x] No out-of-scope changes (no action/read routes, schema, actions or policy; `app/server/main` changes are wiring only)
- [x] No weakened or deleted tests (`app.test.ts`/`server.test.ts` keep their assertions; one socket sign-in test added)
- [x] Error, empty and permission states handled: 400/401/403/404/429; missing config fails closed. Gaps: finding 3 (500 shape → T-008) and finding 1 (local dev).
- [x] No secrets, real names or client data (fictional fixture; test secrets built in code)
- [x] Plan-review open item confirmed by tests: Hono signed-cookie tamper/invalid handling (`auth.session.test.ts:142`) and socket-only IP off Vercel (`server.test.ts:34`, `auth.tester.test.ts:24`)

## Cost
- see ledger
