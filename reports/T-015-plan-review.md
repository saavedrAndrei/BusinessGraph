# T-015 review report (round 1, mode: PLAN)

- Agent: reviewer (fresh context: read only the ticket, plan, and the code the plan makes claims about) · Date: 2026-12-07
- Verdict: **CHANGES** (1 blocker). The overall shape is sound. Fix the blocker in the plan, then the build can start.

## Claims checked against code
| Plan claim | Code | Result |
|---|---|---|
| `VERCEL=1` makes `isLocalDev` false | `apps/api/src/auth/config.ts:39-47` (check at :44) | correct |
| Missing, short, example or `fake-` secret, or demo without passcode, throws `AuthConfigError` naming vars, not values | `config.ts:49-67`, `:24-29` | correct |
| `secureCookies` true whenever not local dev | `config.ts:72` (`secureCookies: strict`) | correct |
| Cookie is SameSite=Lax + HttpOnly; CSRF header `X-CG-CSRF: 1` | `auth/session.ts:21`, `auth/middleware.ts:37-46`, `apps/web/src/api/client.ts:128` | correct |
| `x-real-ip` is trusted only when `VERCEL=1` | `auth/client-ip.ts:29-32`, `app.ts:29` | correct |
| Missing `DATABASE_URL` throws in `openDb`, never falls back to PGlite on Vercel | `apps/api/src/db.ts:20-28` | correct |
| `createDb` hardcodes `max: 5` and default prepare | `packages/core/src/db/client.ts:45` | correct |
| `migrationsFolder` comes from `import.meta.url` | `client.ts:30` | correct (computed at import, only read by `migrate()`, so it's harmless in the function) |
| `db:migrate -w packages/core` uses `DATABASE_URL` | `packages/core/package.json:48`, `db/migrate.ts:4` | correct |
| `demo:reset` needs `DEMO_MODE=true` + `DATABASE_URL`, prints `host= db=` to stderr and the token to stdout | `seed/reset.ts:22-48`, root `package.json:22` | correct, but see finding 3: the target line is printed **and the reset goes ahead immediately** |
| Real-PG tests are gated on `TEST_DATABASE_URL` and use CREATE DATABASE | `ontology.postgres.test.ts:10,24`, `actions.postgres.test.ts:13,19`, `routes.postgres.test.ts:13,19` | correct; the file filters in §6 match the real filenames |
| The `verify.sh` structure check might reject `api/` | `scripts/verify.sh:8-11` only checks that 5 files exist | not a risk. Protected paths (`:22`) don't include `api/` or `vercel.json` |
| Playwright: existing projects get `testIgnore` for smoke | `playwright.config.ts:16` already uses `testIgnore: /editing\.spec\.ts/` | OK, but it has to become an array (finding 6) |
| Sign-out → "old cookie gets 401 on `/api/session`" | `config.ts:4-6`: "a copied cookie stays valid until its `exp`". There's no revocation list in `apps/api/src` | **wrong** (finding 1) |

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | **blocker** | `reports/T-015-impl.md:68` (§5 step 6); `tickets/T-015…md:41` | The plan says that after sign-out, "the old cookie gets 401 on `/api/session`". Sessions are stateless signed cookies (C-04, `auth/config.ts:4-6`). Replaying the copied cookie value returns **200** until `exp`. As written, the smoke test either fails on hosted or pushes the build round into adding server-side revocation, which is out of scope. GC-13 step 5 is satisfied when the browser's cookie is **cleared** and the browser's next request returns 401. The plan also does only one sign-in attempt, so GC-13 steps 1 (no session → 401) and 2 (wrong passcode → no cookie) aren't covered on hosted, yet the ticket names GC-13 as a smoke golden case. | Rewrite step 6: after sign-out, assert `cg_session` is gone from `context.cookies()` (or `Set-Cookie` clears it) and that the browser's own `GET /api/projects/<Harbor>/board` returns 401. Don't replay the raw cookie. Add GC-13 step 1 (unauthenticated board → 401) and step 2 (one wrong-passcode attempt → no cookie). That's 2 sign-in attempts in total, still far under 10/10 min. Otherwise state explicitly which GC-13 steps hosted smoke covers and keep full GC-13 in local e2e. |
| 2 | major | `reports/T-015-impl.md:53` (§4.2), `:52` (§4.1) | Secret leak through assertion messages. If an asset check is written as `expect(body).not.toContain(SMOKE_PASSCODE)` and it fails, Playwright prints the expected value (the real passcode) in the error, the list reporter, and the CI HTML report. Turning off trace, video and screenshots doesn't cover this. The same applies to any `toHaveValue(passcode)` on the sign-in field. | Use boolean checks with a redacted message, e.g. `expect(body.includes(pass), \`passcode found in ${assetPath}\`).toBe(false)`. Never assert on the passcode field's value. Set `reporter: 'list'` only for the BASE_URL run (no HTML report). Add one line to the plan saying so. |
| 3 | major | `reports/T-015-impl.md:27-29` (§2) | Without Q1, the stated mitigation "read the target line" is only post hoc. `reset.ts:44` prints the target and then drops the schema straight away, with no pause or confirmation. A stale `DATABASE_URL` in the shell (for example the `pg-gate` URL versus main) wipes whatever it points to. The dedicated Neon project caps the damage to fictional data. That's acceptable, but the plan shouldn't present the target line as a guard. | In DEPLOY.md: always set the URL inline per command, never `export DATABASE_URL`, and say plainly that the target line isn't a confirmation. Recommend Q1 = yes (see below). If Q1 is approved, also refuse the **pooled** host (`-pooler` in the hostname) for both reset and migrate, so DDL can't go through PgBouncer by mistake. |
| 4 | minor | `reports/T-015-impl.md:83` (§6) | The optional rerun of `routes.postgres` "through the pooled URL to prove `prepare: false` works" doesn't prove it. The test calls `createDb` with the defaults (prepare on), so it tests the wrong setting. The only real coverage of `max:1, prepare:false` under the pooler is the hosted smoke move, and it isn't a race. | Either drop the claim, or add a `TEST_DB_PREPARE=false` switch to the test (one line, generic). The simplest fix is to drop it and record "pooler + prepare:false covered by hosted smoke move only" under Open issues. |
| 5 | minor | `reports/T-015-impl.md:46` (§3) | `createLazyHandler` memoises the init promise. Today a rejection can only come from config (postgres.js connects lazily), so "500 until redeploy" is right. If init ever does I/O, though, a transient failure would stick for the instance's whole life. | Memoise only success. On rejection, cache permanently only `AuthConfigError` or a missing `DATABASE_URL`, and clear the promise otherwise. Or note the assumption in a code comment plus a test. |
| 6 | minor | `playwright.config.ts:12,16` | Plan §5: the global `use.trace` is `'retain-on-failure'`. The plan turns tracing off "in the smoke project", which works only if the project-level `use` overrides it. Also, the chromium `testIgnore` has to become `[/editing\.spec\.ts/, /smoke\.spec\.ts/]`. | When `BASE_URL` is set, set top-level `use: { baseURL, trace: 'off', screenshot: 'off', video: 'off' }` and `retries: 0` (also overriding CI's `retries: 1`, so a retry can't add a second sign-in). |
| 7 | minor | `reports/T-015-impl.md:17,20` (§1) | Unverified bundling: `api/index.ts` → `apps/api/src/*.ts` with `.js` specifiers, plus `@cg/core` resolved through workspace exports to `dist`. Vercel's TS compile of files outside `api/` is assumed to work. It's already noted as a to-verify, and the smoke test would catch it, but only after a deploy. | In the build round, add a local check: `npx tsc`/`esbuild` bundle of `api/index.ts` (or `vercel build` if Andrei runs it) as one DEPLOY.md step before the first deploy. |
| 8 | minor | `reports/T-015-impl.md:67` (§5 step 5) | The move-back in `finally` may need the item's current version (optimistic concurrency, T-004). If step 4 partly succeeded, a hard-coded version fails, and the demo is left moved. | GET the item (or the board) inside `finally` to read the current version and stage before moving back. If the restore fails, fail the test loudly and tell Andrei to run `demo:reset`. |
| 9 | minor | `tickets/T-015…md:30` | The Verify line needs `SMOKE_PASSCODE`. The plan records this under Deviations. | Fine. Keep it listed under Deviations in the build report. |

## Brief checklist
- **Correctness of claims:** all checked claims are correct except finding 1 (blocking).
- **D-010 platform neutrality:** OK. The Vercel adapter stays in a ~5-line `api/index.ts`. `createLazyHandler` uses only Hono and Node. `max` and `prepare` are generic postgres.js options with unchanged defaults and a planned test (`client.test.ts`).
- **Migrations and reset:** manual, from the laptop, over the direct URL, never on a cold start. OK. Wrong-DB protection is weak without Q1 (finding 3).
- **Smoke:** skipped without `BASE_URL` (`testIgnore` plus `test.skip`). With `BASE_URL`, `webServer: []` means no local server and no port 8787. It cleans up its move (finding 8 hardens this). Passcode exposure: traces are off, but assertion messages are a gap (finding 2).
- **Real-PG gate:** the commands are exact and cover T-003 (ontology.postgres + migrate CLI), T-004 (actions.postgres), T-008 (routes.postgres) and T-006 (reset twice). The CREATEDB need on Neon is correctly marked to verify. "Passed, not skipped" is the right acceptance signal.
- **Scope and size:** 10 files (12 with Q1) fits about $4 if the build round keeps DEPLOY.md tight. Nothing has to be cut. If budget runs short, drop the hosted asset scan beyond the `SMOKE_PASSCODE` check, because the local `bundle.spec.ts` already covers the patterns. No AC is missing. The AC "free-tier limits checked" needs Andrei, because agents have no web access (stated in §7).
- **Free tiers:** every number is marked to verify, and none are stated as fact. OK.

## Advice on Q1–Q4 (non-blocking, for Andrei)
- **Q1: yes.** It's a small guard with high value. Also refuse `-pooler` hosts for reset and migrate. It needs a D-entry and an env var added to SPEC §5.
- **Q2:** public URL behind the passcode is fine for fictional data. Rotate the passcode after each demo audience. Keep Deployment Protection on for previews.
- **Q3:** read the Hobby terms before the deploy. If a venture demo for prospects counts as commercial, budget for Pro or present it as a personal or portfolio project. Decide before sharing the URL externally.
- **Q4:** pick one region pair close to Andrei and colocate the Neon and Vercel function regions. Latency between them matters more than latency to viewers.

## Checks
- [x] Plan meets the ticket's acceptance criteria and contracts (after finding 1)
- [x] Fits ARCHITECTURE/D-010 (thin platform entry, core framework-free, policy on the server)
- [x] Names its tests
- [x] No out-of-scope work planned (custom domain and remote MCP excluded)
- [n/a] Weakened tests (plan only)
- [x] No secrets, real names or client data in the plan

## Cost
- see ledger
