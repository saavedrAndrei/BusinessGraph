# T-015 security report (round 2, CODE)

- Agent: security reviewer · Date: 2026-12-07
- Scope: `git diff main...HEAD` on `t015-deploy-vercel-neon`. Round-1 findings are in `reports/T-015-plan-security.md`, and D-027 applies. I also read the postgres.js connection parsing in `node_modules/postgres/src/index.js`.
- Verdict: **PASS**. There are 0 high, 0 medium and 5 low findings. M1 and M2 from round 1 are resolved. No finding below blocks the merge.

## Round-1 blockers
- **M1: resolved.** `apps/api/src/auth/config.ts:67-69` refuses a `DEMO_PASSCODE` under `MIN_DEMO_PASSCODE_LENGTH` (20) when strict. The error names the variable only. `auth.config.test.ts:81-95` checks both 19 chars (refused, value not echoed) and exactly 20 chars (accepted). Local dev still accepts short passcodes (`:103`).
- **M2: resolved.**
  - When `BASE_URL` is set, `playwright.config.ts:9-18` is a separate config: `reporter: 'list'` and top-level `trace`, `video` and `screenshot` all `'off'`, with no html reporter and no retries.
  - `smoke.spec.ts` compares against the passcode only through booleans (`:80`, `:133`). The value appears only in `locator.fill` (`:82`), never in a title or a log.
  - The spec skips without `BASE_URL` (`:13`). Locally it is ignored by the `chromium` project and only skipped in `smoke`.
  - No reference to `BASE_URL`, `SMOKE_PASSCODE` or `smoke` exists in `.github/`, `scripts/` or `package.json`, so CI never runs it.

## Findings
| # | Severity | Area | Issue (file:line · abuse) | Fix |
|---|---|---|---|---|
| L1 | low | Destructive-command guard | `target-guard.ts:19` checks `new URL(url).hostname`, but postgres.js picks the host from `query.host` first and from `PGHOST` when the URL host is empty (`postgres/src/index.js:733,740`). So `postgres://u:p@localhost/db?host=ep-x-pooler…` passes as local and connects to Neon, skipping both the confirm check and the `-pooler` check. `postgres:///db` with `PGHOST` set also passes as local (`''` is in `LOCAL_HOSTS`, `:9`). The host is also matched as written: postgres.js parses the URL itself, and percent-encoded or multi-host forms (`a,b`) are not normalised the same way. This is accidental-misuse only (Neon URLs carry no `host=`), and the data is fictional. Case, port and `[::1]` are handled correctly. | Refuse when the URL has a `host` or `hostaddr` query parameter. Treat an empty hostname as non-local unless `PGHOST` is unset or local. Optionally refuse `%` and `,` in the host. Add one test each. |
| L2 | low | Secret persistence | `DEPLOY.md:28-41,70` puts the DB URLs (which include the password) and `SMOKE_PASSCODE` inline on the command line. That correctly avoids `export`, but zsh writes the line to `~/.zsh_history` in plain text. | DEPLOY.md: prefix each command with a space and `setopt HIST_IGNORE_SPACE`, or read the values with `read -s VAR` and `unset` them afterwards. |
| L3 | low | Hardening headers (round-1 L5, open) | `vercel.json:15-17` sets only `Cache-Control: no-store` on `/api`. There is no `nosniff`, no `Referrer-Policy` and no `frame-ancestors`/`X-Frame-Options`, so the board, which has write actions, can be framed. | Add these on `/(.*)`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, and `Content-Security-Policy: frame-ancestors 'none'`. |
| L4 | low | Rate-limit IP (to verify) | `client-ip.ts` is unchanged and trusts `x-real-ip` only when `onVercel`, which is correct. Whether Vercel overwrites a client-sent `x-real-ip` is still unverified. If it doesn't, a client can rotate the value and bypass the per-IP limit, though the 20+ char passcode limits the impact. | During the step-8 smoke, Andrei sends one request with a forged `x-real-ip` and checks in the function log or behaviour that it is ignored. Record the result in the PR. |
| L5 | low | `CG_LOCAL_DEV` warning (round-1 L4, open) | It is inert on Vercel, and `serverless.test.ts:29-44` proves there is no PGlite fallback. Nothing logs that it was ignored, though. | Optional: log one warning line in `serverless.ts`. |

## Brief checks
1. **M1/M2:** resolved (see above).
2. **Guard:** exact, case-normalised hostname match. The `-pooler` label is refused even when the confirm value matches (`target-guard.ts:23`). Refusal messages give the host only, never the user or password, and an invalid URL echoes nothing (`:21`, tested `target-guard.test.ts:20-25`). The guard runs before any connection (`reset.ts:45`, `migrate.ts:7-12`; tested `:51-69`). Gaps are in L1.
3. **Secrets:**
   - `vercel.json`, the DEPLOY.md examples and the tests hold only placeholders and fictional values.
   - The smoke also scans the hosted bundle for connection strings and variable names.
   - `build.sourcemap: false` is explicit (`vite.config.ts:14`).
   - `.vercel/` is git-ignored.
   - `openssl rand -base64 48` (384 bits) and `-base64 18` (24 chars, 144 bits) are strong.
   - "Never `export DATABASE_URL`" is stated (`DEPLOY.md:13`).
4. **Serverless entry:**
   - An init failure returns a generic `500 {code:"INTERNAL"}` with `no-store` and no stack. Only `nameOf(err)` is logged, and a test checks that no value leaks.
   - A failed init is not cached: `ready = null` (`serverless.ts:46`), tested by retry-then-reuse.
   - There is no CORS middleware. `OPTIONS` just routes to Hono.
   - Cookie flags are unchanged (strict ⇒ Secure, HttpOnly, SameSite=Lax), and the smoke asserts Secure and HttpOnly.
   - `x-real-ip` is trusted only on Vercel (L4).
5. **Previews:** env vars are Production scope only and marked Sensitive. The Neon integration is explicitly not used. Deployment Protection stays on, and previews fail closed (`DEPLOY.md:51-60`).
6. **`npm audit --omit=dev`:** `found 0 vulnerabilities`. No new dependencies.

## Checklist
- [x] Permissions enforced on the server, not only in the UI (app unchanged; same-origin rewrite only)
- [x] Individuals protected: no new per-person data or metrics; fictional seed only
- [x] Input validation and injection: no new inputs; Drizzle unchanged
- [x] Secrets: none in code, logs or client bundle (shell history in L2)
- [x] New dependencies reviewed: none added; audit clean
- [x] Audit: the event log is unchanged; the smoke's two append-only events are documented, with a reset step

## Cost
- see ledger
