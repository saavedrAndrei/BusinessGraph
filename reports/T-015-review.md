# T-015 review report (round 2, mode: CODE)

- Agent: reviewer (fresh context: read the diff `main...HEAD`, the round-1 plan review, then the impl report's Round 2 section) · Date: 2026-12-07
- Verdict: **NO BLOCKERS → APPROVE**. 0 blockers, 0 major, 6 minor. Several platform behaviours can only be proven by the hosted run (listed below).
- Not run, per brief: `scripts/verify.sh` and Playwright (the coordinator runs them). The impl report says verify was OK; I have not confirmed that.

## Round-1 findings
| R1 # | Status | Evidence |
|---|---|---|
| 1 blocker (sign-out replay) | **resolved** | `tests/e2e/smoke.spec.ts`: after DELETE → 204, it asserts no `cg_session` in `context.cookies()` and that the browser's `GET /api/session` → 401. GC-13 steps 1–2 are a separate test. A wrong passcode with an unknown actor gives the same 401 (`auth.session.test.ts:105`). |
| 2 major (passcode in assertion messages) | **resolved** | Only boolean checks against `PASSCODE`. BASE_URL config: `reporter: 'list'`, trace/video/screenshot off, `retries: 0`. |
| 3 major (stale URL) | **resolved** | `target-guard.ts`; DEPLOY.md: "inline, never export"; `-pooler` refused for both reset and migrate. |
| 4 minor (pooler rerun claim) | resolved | Claim dropped; listed under Open issues. |
| 5 minor (memoised failure) | resolved | `serverless.ts` clears `ready` when init fails; tested (`serverless.test.ts` "retried on the next request"). |
| 6 minor (trace / testIgnore) | resolved | Top-level `use` in BASE_URL mode; chromium `testIgnore: /(editing\|smoke)\.spec\.ts/`. |
| 7 minor (local bundle check) | **deferred, reason given** | Dropped for budget (impl report line 160) and listed as a follow-up. The hosted smoke health check is now the only proof that bundling works. See "Verify on deploy". |
| 8 minor (move-back version) | resolved | The `finally` block re-reads the item and restores it with the current version, only if the stage is not `now`. |
| 9 minor (Verify line) | resolved | The ticket Verify line was updated. |

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | `packages/core/src/db/target-guard.ts:9,18-19` | `''` counts as local. postgres.js falls back to `PGHOST` (and honours a `?host=` query param) when the URL has no hostname. So `postgres:///db` with a remote `PGHOST`, or `postgres://localhost/db?host=<remote>`, would pass the guard and hit a remote DB. This needs a deliberately odd URL, so the accident risk is low. Uppercase (lowercased), port (`hostname` drops it), and `[::1]` are handled correctly. | Refuse when `new URL(url).searchParams.has('host')`. Treat `''` as local only when `PGHOST` is unset or local. Add test cases for uppercase, port, `[::1]`, empty host and `?host=`. |
| 2 | minor | `apps/api/src/serverless.ts:42-47` | Every awaiter of a rejected init does `ready = null` unconditionally. The window is tiny (all of them resume in the same microtask drain), but a later fix could make a stale awaiter wipe a newer in-flight init and open a second pool. Separately, if `createApp` throws after `openDb` succeeds, that pool is leaked on retry. | Use `const p = (ready ??= init()); … catch { if (ready === p) ready = null; }`. Optionally close the handle if a step after `openDb` throws. |
| 3 | minor | `api/index.ts:10-15` | No `HEAD` export. `HEAD /api/health`, which uptime monitors often send, will probably get 405 from the platform rather than Hono. | Add `export const HEAD = handler;`. |
| 4 | minor | `tests/e2e/smoke.spec.ts` (whole file) | The T-002 local placeholder test ("web root shows the placeholder page") was **deleted**: it now runs only with BASE_URL. That is a removed local test, though it is stated in the impl report ("replaces the T-002 placeholder"). I did not confirm that another local spec checks that `/` renders. | Confirm that a local spec (e.g. sign-in or board) loads `/` and checks a heading. If none does, restore a one-line root render test in the chromium project. |
| 5 | minor | `docs/DEPLOY.md:§6.1–6.2` | Importing the repo in Vercel triggers a first production deploy before the env vars exist. It fails closed (500), but the order reads as if the env vars come first. | Add: "the first import deploy will 500; after setting env vars, Redeploy". §8.1 partly covers this. |
| 6 | minor | `packages/core/src/seed/seed.test.ts:397-403` | The brief said only one fixture changed. There are **two**: `auth.config.test.ts` PASS (18 → 23 chars), and this one, which adds `DEMO_RESET_CONFIRM_HOST` so the foreign-data refusal is still what's under test. Its assertions are unchanged, so neither change weakens a test. | None. Noted for accuracy. |

## Checks against the brief
- **`api/index.ts` without an adapter:** the code is correct *if* Vercel's Node runtime calls named method exports with a web `Request` and streams the returned `Response`. Hono reads the body from `Request`, so no Node stream shim is needed. Base path: the rewrite `/api/(.*) → /api` relies on `request.url` keeping the original `/api/...` path. If it doesn't, every route 404s except none, and health fails. **Verify on deploy.**
- **Init retry:** a failed init is not cached (tested). Concurrent first requests share one promise, because `??=` is synchronous before the first `await`, so only one pool is created. See finding 2 for the hardening.
- **Guard:** exact hostname match against a lowercased host. `-pooler` is checked on the first label, before the local check, and refused for both reset (before `openDb`) and migrate. localhost, 127.0.0.1 and `[::1]` are allowed. Uppercase, port and IPv6 can't bypass it. Only the empty-host and `?host=` paths can (finding 1).
- **playwright.config.ts:** the local branch is identical to main (same projects, editing depends on chromium, API `reuseExistingServer: false`, same webServers), plus an inert `smoke` project whose tests skip. The BASE_URL branch has `testMatch` smoke only, one project, and no `webServer`, so no local server and no port 8787.
- **Smoke:** reads the current version before restoring. Passcode checks are boolean only. GC-13 steps 1–2 and sign-out are checked the stateless way. Non-passcode `not.toContain('cg_session=')` is fine.
- **D-010:** the Vercel specifics are only `api/index.ts` and `vercel.json`. `PostgresOptions` and `postgresClientOptions` are generic, keep the defaults (5, prepare on), and are unit tested.
- **DEPLOY.md:** the steps are complete and in order (Neon → real-PG gate → migrate/seed → secrets → Vercel → Hobby terms → deploy/smoke → reset → operate → rollback → teardown). URLs are inline per command, Production scope only, Sensitive. There are steps for the Hobby terms (§7), passcode rotation (§9) and teardown (§11).
- **Weakened tests:** none (see finding 6).

## Verify on deploy (only the hosted run can prove these)
1. Vercel's Node runtime invokes the web-standard `GET`/`POST`/… exports with a `Request`, and the request body reaches Hono.
2. The rewrite keeps the original `/api/...` path in `request.url`.
3. The function bundle resolves `../apps/api/src/*.js` → `.ts` and `@cg/core/*` → the built `dist`. `migrationsFolder` (`import.meta.url`) at import does not throw.
4. `maxDuration: 10` and `regions: ["fra1"]` are accepted on Hobby.
5. The SPA catch-all rewrite does not shadow `/assets/*` (filesystem first).
6. `prepare: false` + `max: 1` work through the Neon pooler (the GC-01 move).
7. The real-PG gate on Neon has the CREATEDB rights the `*.postgres` tests need.

## Checks
- [x] Matches the ticket's acceptance criteria and contracts (the hosted parts are pending Andrei's run)
- [x] Plan vs. what was built: differences explained (no adapter, bundle.spec dropped)
- [x] No out-of-scope changes
- [x] No weakened tests; one local placeholder test was replaced (finding 4)
- [x] Error, empty and permission states handled (init fail → 500 INTERNAL, no values logged; previews fail closed)
- [x] No secrets, real names or client data (fictional C-07 names; placeholders in the docs)

## Cost
- see ledger
