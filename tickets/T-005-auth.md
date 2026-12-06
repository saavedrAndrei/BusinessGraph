# T-005: Auth: demo sessions, agent tokens, AuthProvider

| Field | Value |
|---|---|
| Story | US-01, US-08 (auth part) |
| Contracts | C-04; D-009, D-014 |
| Depends on | T-003 |
| Risk | high (auth) |
| Security-relevant | yes |
| Budget | $10 · max 3 rounds |
| Branch | t005-auth |

## Goal
The API can tell who is calling: a person via a passcode-gated signed session cookie, or an agent via a hashed bearer token with `read` scope, behind one `AuthProvider` interface.

## Acceptance criteria
- [ ] `AuthProvider` interface in core; demo implementation in `apps/api/src/auth`.
- [ ] `GET /api/demo/actors`, `POST /api/session`, `GET /api/session`, `DELETE /api/session` per C-04 (cookie flags, 12 h expiry, constant-time passcode compare).
- [ ] Rate limit: 10 failed passcode attempts per IP per 10 min → `429`.
- [ ] Bearer `cg_agent_…` tokens: SHA-256 stored, plaintext never stored or logged; revoked → `401`; scopes resolved onto the request actor.
- [ ] Middleware resolves `{ actor, kind, scopes }` or returns `401 UNAUTHENTICATED`; CSRF header `X-CG-CSRF: 1` required on cookie-authenticated writes.
- [ ] Token creation function used by the seed (T-006) prints plaintext once.

## Golden cases that must pass
- GC-13 (API part)

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm test -w apps/api -- auth
```

## Out of scope
- Action or read routes (T-008)
- Sign-in UI (T-010)
- Real OIDC

## Plan (written by the implementer before coding)
The full plan, with its rationale and six review questions, is in `reports/T-005-impl.md` §Plan.

- **Files to touch:**
  - Core: `packages/core/src/auth/{types,tokens,actors,index}.ts` plus tests, and one `"./auth"` export in `packages/core/package.json`. Nothing else in core: no `schema.ts`, `drizzle/`, `actions/` or `policy/`.
  - API: `apps/api/src/auth/{config,errors,session,passcode,rate-limit,client-ip,demo-provider,middleware,routes}.ts` plus `auth.*.test.ts`. Also `app.ts`, `server.ts` and `main.ts` for the `createApp(deps)` wiring, and the existing `app.test.ts` and `server.test.ts`, whose assertions stay the same.
- **Approach:**
  - `AuthProvider.authenticate(headers) → AuthResult` returns `{ actor: Actor, kind: 'session'|'token', scopes }`. A demo provider in the API implements it.
  - `cg_session` is signed with Hono's `setSignedCookie` (HMAC-SHA256 with `SESSION_SECRET`). The payload `{v,sub,iat,exp}` carries the expiry, which is checked against the injected clock. The cookie is httpOnly, SameSite=Lax, `Max-Age=43200`, and Secure when `NODE_ENV=production`.
  - The passcode is checked with `timingSafeEqual` on SHA-256 digests. All three failure cases return one identical `401` body.
  - Rate limit: a sliding window in memory, 10 failures per IP per 10 min → `429`. The IP is the socket address locally and `x-real-ip` only on Vercel. A success doesn't reset the counter.
  - Agent tokens are `cg_agent_` + 32 random bytes in base64url. The SHA-256 hex is stored, and lookup is by hash; revoked → `401`. The seed calls `createAgentToken(db, {actorId})` from `@cg/core/auth`, which returns the plaintext once.
  - Middleware is default-deny on `/api/*` with a public allowlist. A Bearer header takes precedence over the cookie, with no fallback. A non-GET request without Bearer must send `X-CG-CSRF: 1`, otherwise `403`.
  - Demo routes are gated on `DEMO_MODE=true`. Configuration fails closed: there is no default secret.
- **Tests to write first:** core token and actor tests. API tests for session, passcode, rate limit, middleware/CSRF, demo actors, config and logging, plus GC-13 (API part). All use `createTestDb()`, a fixture built in the test, an injected clock and `app.request()`.
- **Plan review needed:** yes → reviewed by: ____
