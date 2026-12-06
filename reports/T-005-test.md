# T-005 test report (round 1)

- Agent: tester · Branch tested: t005-auth · Commit: see git log (tests + this report) · Date: 2026-12-06
- Verdict: PASS

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| 1. `AuthProvider` in core, demo impl in `apps/api/src/auth` | PASS | Read `packages/core/src/auth/types.ts`, `apps/api/src/auth/demo-provider.ts`; wired in `app.ts`; typecheck in verify.sh OK. Middleware tests (`auth.middleware.test.ts`) go through the provider for session and token. |
| 2. Demo routes per C-04: cookie flags, 12 h, constant-time compare | PASS | `auth.session.test.ts` asserts HttpOnly, SameSite=Lax, Max-Age=43200, Path=/, no Secure locally; tampered / wrong-secret / expired (payload clock, not just Max-Age) / future-iat / over-long-exp cookies → 401; DELETE clears (Max-Age=0), idempotent; wrong passcode, agent actor and unknown actor give byte-identical 401 bodies and headers. Passcode compare uses `timingSafeEqual` on SHA-256 digests (read `passcode.ts`, `auth.passcode.test.ts` passes). **Added** `auth.tester.test.ts`: through real `loadAuthConfig → createApp`, `NODE_ENV=production` and `VERCEL=1` both give Secure+HttpOnly+SameSite=Lax+Max-Age=43200. DEMO_MODE off → 404 for actors and sign-in (tested). Missing `SESSION_SECRET` / `DEMO_PASSCODE` throws, placeholder refused in production/Vercel (`auth.config.test.ts` + added test). |
| 3. Rate limit 10 fails/IP/10 min → 429 | PASS | `auth.rate-limit.test.ts`: 11th attempt → 429 `RATE_LIMITED` with Retry-After 600, correct passcode still 429, other IP 204, window reopens, malformed bodies count. **Added**: with the default resolver off Vercel, rotating `X-Forwarded-For`/`X-Real-IP` does not evade the limit (429 on the 11th); on Vercel, `x-real-ip` buckets are separate. |
| 4. Bearer `cg_agent_` tokens: SHA-256 stored, never plaintext, never logged; revoked → 401; scopes | PASS | `packages/core auth.tokens.test.ts`: row hash = sha256(token), 64-hex, scopes `["read"]`, no column holds the plaintext. **Added**: raw `SELECT * FROM actor_token` dump contains the hash but not the token or its random part. Revoked → 401 (api middleware + core test). Resolved identity `{actor, kind:'token', scopes:['read']}`. Logging: `auth.logging.test.ts` spies all console methods; no passcode, token, cookie or secret. Grep of non-test API source: only `main.ts` has a `console.log` (startup line, no secrets). Note: the logging test is partly vacuous, since nothing logs by design. It would only catch a future `console.*` addition. |
| 5. Middleware: `401 UNAUTHENTICATED` or identity; CSRF on cookie writes | PASS | `auth.middleware.test.ts`: no creds → 401 C-02 body; cookie POST without header, or with `x-cg-csrf: yes` → 403; with `1` → 200; Bearer POST exempt; invalid Bearer never falls back to a valid cookie; exact allowlist: `/api/session/x`, `/api/demo/actors/extra`, `PUT /api/session` → 401; POST/DELETE `/api/session` also need the header. |
| 6. Token creation function for the seed prints plaintext once | PASS | `createAgentToken(db,{actorId})` returns `{tokenId, token}` once (core test); refuses person/unknown actors; "logs nothing" test passes. T-006's seed will print it; this ticket only provides the function. |

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| GC-13 (API part) | PASS | `auth.gc13.test.ts`: no session → 401; wrong passcode → 401, no Set-Cookie; correct → 204 + cookie, `/api/session` 200; DELETE with CSRF → 204 + `Max-Age=0`; request without the cookie → 401. The board route is T-008; auth runs before routing, so the test is valid. |

## Regression
- `scripts/verify.sh` → `verify: OK` (typecheck, lint, prettier, tests, build, e2e all pass).
- `npm test -w apps/api -- auth` → 8 files, 47 tests passed (includes my 5 added tests).
- `npm test -w packages/core -- auth` → 9 passed.
- My added file passes eslint and prettier.

## Observations (not ACs)
- `npm run dev -w apps/api` (documented in `CLAUDE.md`) will now **not start** on a machine without Postgres and auth env. `main.ts` calls `loadAuthConfig(process.env)` (needs `SESSION_SECRET` ≥ 32 chars, plus `DEMO_PASSCODE` when `DEMO_MODE=true`) and then `createDb({url: DATABASE_URL})`, which throws without a URL (see `packages/core/src/db/client.ts`, "no silent fallback"). I confirmed this by reading the code and did not run it. `createPgliteDb()` exists, but `main.ts` doesn't use it. It also never calls `migrate()`. Suggest a documented local path (PGlite behind an explicit flag, or a CLAUDE.md note listing the required env vars).
- Sessions are stateless: a copied cookie stays valid until `exp` after sign-out; rotating `SESSION_SECRET` is the revoke-all lever (documented in `config.ts`).

## Failures for the implementer
None.

## Cost
- see ledger
