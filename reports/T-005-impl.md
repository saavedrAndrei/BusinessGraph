# T-005 implementation report (round 1, BUILD)

- Agent: implementer · Branch: t005-auth · Date: 2026-12-06
- Status: done (built from the approved plan; all 7 plan-review findings and Q1–Q6 decisions applied)

The plan below is the approved plan, kept as written. Where the build differs from it, the change is listed under "Done" → "Changes from the plan".

## Plan

I checked these installed APIs instead of guessing (L-008):
- `hono@4.13.23` `hono/cookie`: `setSignedCookie`, `getSignedCookie`, `deleteCookie`. Signing is HMAC-SHA256 via WebCrypto (`crypto.subtle.sign`). Checking uses `crypto.subtle.verify`, which compares in constant time. A bad signature returns `false`.
- `hono/vercel` `getConnInfo`: reads only `x-real-ip`.
- `@hono/node-server/conninfo`: gets the address from the socket.
- `node:crypto`: `randomBytes`, `createHash`, `timingSafeEqual`.

**No new dependencies.**

### 0. Files

**Core.** Only `packages/core/src/auth/`, plus one export line in `packages/core/package.json`:
| File | Contents |
|---|---|
| `src/auth/types.ts` | `Scope`, `CredentialKind`, `RequestIdentity`, `AuthResult`, `AuthProvider` |
| `src/auth/tokens.ts` | `AGENT_TOKEN_PREFIX`, `generateAgentToken()`, `hashAgentToken()`, `createAgentToken(db, …)`, `resolveAgentToken(db, plaintext)` |
| `src/auth/actors.ts` | `findActorById(db, id)`, `listPersonActors(db)`, plus a row → C-01 `Actor` mapper. This keeps `drizzle-orm` out of the API. |
| `src/auth/index.ts` | Barrel |
| `src/auth/*.test.ts` | Core tests |
| `package.json` | Adds `"./auth"` with the same three conditions as `./db`. `src/index.ts` stays untouched: the subpath is enough. |

I won't touch `schema.ts`, `drizzle/`, `actions/` or `policy/`.

**API.** `apps/api/src/auth/`:
| File | Contents |
|---|---|
| `config.ts` | `loadAuthConfig(env)` (fail closed, see §8) |
| `errors.ts` | `errorBody(code, message)` in the C-02 error format. T-008 may move it. |
| `session.ts` | Payload encode/decode, `SESSION_COOKIE = 'cg_session'`, `SESSION_TTL_S = 43_200` |
| `passcode.ts` | `passcodeMatches(input, expected)` |
| `rate-limit.ts` | `createFailureLimiter({ max: 10, windowMs: 600_000, now })` |
| `client-ip.ts` | `defaultClientIp(c, { onVercel })` |
| `demo-provider.ts` | `createDemoAuthProvider({ db, config, now })`, which implements `AuthProvider` |
| `middleware.ts` | `requireAuth(provider)`, `csrfGuard()` |
| `routes.ts` | `demoAuthRoutes(…)` |
| `auth.*.test.ts` | API tests |

`app.ts`, `server.ts` and `main.ts` change as well (see §6, "Wiring").

### 1. `AuthProvider` (core, `@cg/core/auth`)
```ts
export type Scope = 'read' | 'write';                // 'write' is internal only, never stored
export type CredentialKind = 'session' | 'token';
export interface RequestIdentity {
  actor: Actor;                                      // C-01 Actor (Zod type from ontology/types.ts)
  kind: CredentialKind;                              // how the caller authenticated
  scopes: readonly Scope[];
}
export type AuthResult =
  | { ok: true; identity: RequestIdentity }
  | { ok: false; reason: 'missing' | 'invalid' | 'expired' | 'revoked' };  // for logs only, never sent to the client
export interface AuthProvider {
  /** Resolves the caller from request headers. Never throws on bad credentials. */
  authenticate(headers: Headers): Promise<AuthResult>;
}
```
- **`kind`** is the credential kind, not the actor kind, because `actor.kind` already holds the actor kind. CSRF depends on the credential kind.
- **Scopes.** A person session gets `['read','write']`. An agent token gets the scopes stored on its row (`['read']` in R1). `write` only means the caller may *attempt* actions: lane ownership is still checked by T-004 policy. T-008 can then reject agent writes (GC-09) with `scopes.includes('write')`, without special-casing agents.
- **Wiring to T-004.** T-008 does `runAction(db, identity.actor, …)`, so the policy gets exactly the C-01 `Actor`.
- **Replacing the demo with OIDC (D-009).** `authenticate` takes standard Web `Headers` and returns a framework-neutral identity, so nothing about Hono or the demo leaks out of it. An OIDC provider would:
  - implement `authenticate`, validating its own session or JWT and mapping the subject to an `Actor` row;
  - mount its own login and callback routes in place of `demoAuthRoutes`;
  - keep calling the shared `resolveAgentToken` for Bearer tokens.

  `requireAuth`, the CSRF guard, T-008 routes and policy don't change.

### 2. Session cookie `cg_session`
- **Value.** `base64url(JSON.stringify({ v: 1, sub: actorId, iat, exp }))`, where `iat` and `exp` are Unix seconds and `exp = iat + 43_200`. Hono's `setSignedCookie` appends `.` + base64 HMAC-SHA256 computed with `SESSION_SECRET`. The cookie holds no name, no passcode and no scopes.
- **Checks on every request**, in this order:
  1. `getSignedCookie(...)` returns a string; `false` means the signature is bad → `invalid`.
  2. Base64url and JSON decode; `v === 1`; `sub` is a UUID.
  3. **`exp > now()`**. This uses the injected clock, so expiry is enforced inside the signed payload and not only by `Max-Age`.
  4. `findActorById(sub)` exists and has `kind === 'person'`. Otherwise → `invalid`, which covers an actor deleted by `demo:reset`.
- **Flags.** `httpOnly`, `sameSite: 'Lax'`, `path: '/'`, `maxAge: 43200`, and `secure: config.secureCookies`.
  - `secureCookies = env.NODE_ENV === 'production'`. Vercel sets this, while local `tsx`, Vitest and the Playwright preview don't, so plain-http localhost keeps working.
  - Tests inject `secureCookies` directly. I didn't use a `__Host-` prefix because the cookie name is fixed by C-04.
- **Sign-out.** `DELETE /api/session` sends `Max-Age=0` with the same path and flags, then returns `204`. It's public and idempotent, so it returns `204` even with no session.
  - Because the cookie is stateless, **a copied cookie stays valid until its `exp` (at most 12 h)**.
  - I think that's acceptable for R1: the data is fictional and the passcode already lets anyone become any actor (ARCHITECTURE §6).
  - Real revocation would need server state, either a per-actor `session_epoch` or a session table. That's a schema change, so it's out of scope → **Question 1.**

### 3. Passcode
- **Constant-time compare.** `passcodeMatches(input, expected)` = `timingSafeEqual(sha256(input), sha256(expected))`. Both digests are always 32 bytes, so neither the length nor a shared prefix leaks. The expected digest is computed once, at startup.
- **Body schema (Zod).** `{ passcode: string(1..256), actorId: uuid }`. A malformed body → `400 VALIDATION_FAILED`, and **counts as a failed attempt** so it can't be used to probe for free.
- **Handler order:**
  1. Rate-limit check.
  2. Compute the passcode match *and* run `findActorById`. Both always run, whatever the first result, so the timing doesn't depend on which one failed.
  3. If the passcode is wrong, or the actor is missing or not a `person` → record a failure, then return `401` with **one identical body**: `{ ok:false, error:{ code:'UNAUTHENTICATED', message:'Wrong passcode or unknown person.' } }`. No `Set-Cookie` is sent.
  4. On success → set the cookie and return `204`.

  The test asserts that the three failure cases return byte-identical bodies and headers, apart from `Date`.
- **Logs.** The passcode is never logged. No code path logs request bodies.

### 4. Rate limit
- **Rule.** A sliding window of failure timestamps per IP key. If a key has 10 or more failures in the last 10 minutes, the request gets `429` *before* the passcode is checked, with a `Retry-After` header in seconds until the oldest failure expires. Requests rejected with `429` aren't recorded, so the lockout doesn't extend itself.
- **Body.** `{ ok:false, error:{ code:'RATE_LIMITED', message:'Too many attempts, try again later.' } }`. C-02 has no code for 429 → **deviation + Question 3.**
- **Success doesn't reset the counter.** If it did, someone sharing a NAT with a real user would get fresh attempts every time that user signed in. A real user only hits the limit by mistyping 10 times.
- **Client IP** comes from `defaultClientIp`, which is injected into `createApp`:
  - **On Vercel** (`env.VERCEL === '1'`, set by the platform): trust **`x-real-ip`**, which Vercel's edge overwrites with the real client address. I don't read `X-Forwarded-For`.
  - **Anywhere else** (local node): use the socket address from `@hono/node-server/conninfo`. **No header is trusted**, because without a trusted proxy any header can be forged.
  - **If neither works** (for example `app.request()` in tests): use the key `'unknown'`. That's one shared bucket, which fails safe.
  - If we move to containers (D-010), the trusted-proxy rule has to be revisited.
- **Store.** An in-process `Map<ip, number[]>`, pruned on every access and capped at 10 000 keys (the oldest is evicted). On serverless, each instance has its own map, so the real limit is 10 × the number of warm instances, and it resets on cold start.
  - That's acceptable for a fictional demo where the passcode only unlocks fictional data.
  - A durable limiter would need a table, which is a schema change → **Question 2.**

### 5. Agent tokens (core `src/auth/tokens.ts`)
- **Format.** `cg_agent_` + `randomBytes(32).toString('base64url')`: 256 bits, 43 characters, matching `^cg_agent_[A-Za-z0-9_-]{43}$`.
- **Hash.** `hashAgentToken(t)` = `createHash('sha256').update(t).digest('hex')`, computed over the full string including the prefix.
- **`createAgentToken(db, { actorId, now? })`** returns `{ tokenId, token }`. It's in core at `@cg/core/auth`, and **the seed (T-006) calls it**.
  - It inserts only `{ orgId (from the actor), actorId, tokenHash, scopes:['read'], createdAt }`.
  - It refuses (throws) unless the actor exists and is an `agent`.
  - The plaintext exists only in the return value. Core never logs it.
  - **Printing it once is the seed CLI's job** (T-006 / `demo:reset`, US-09). This AC is met by the function returning the plaintext exactly once: it can't be recovered later because only the hash is stored.
- **`resolveAgentToken(db, plaintext)`** returns `RequestIdentity | AuthResult-failure`:
  1. Regex check (a malformed token → `invalid`, without touching the DB).
  2. Hash.
  3. `SELECT … FROM actor_token JOIN actor ON … WHERE token_hash = $1`.

  It returns `invalid` if there's no row, and `revoked` if `revoked_at` is set. Both become `401`. It also requires `actor.kind === 'agent'`. On success it returns `{ actor, kind:'token', scopes: row.scopes }`.

  Looking up by hash is safe against timing attacks: an attacker would need preimages of a 256-bit secret.

### 6. Middleware and CSRF
- **`requireAuth(provider)`**: on `ok` it sets `c.set('identity', identity)`. Otherwise it returns `401` with `{ ok:false, error:{ code:'UNAUTHENTICATED', message:'Sign in required.' } }`. The `reason` goes only to the structured request log, never to the body.
- **Precedence.** If an `Authorization` header is present, **only** the Bearer token is considered and the cookie is ignored:
  - an invalid Bearer is `401` even when a valid cookie is also present (no fallback);
  - a non-`Bearer` scheme is `401`.

  That way, a failing explicit credential can never quietly fall back to the ambient cookie.
- **CSRF** (`csrfGuard`): every request whose method isn't GET, HEAD or OPTIONS must send `X-CG-CSRF: 1` unless it is Bearer-authenticated. Missing → `403 FORBIDDEN`, `'Missing CSRF header.'`.
  - **Bearer requests skip it**: the token isn't sent automatically by the browser, so CSRF doesn't apply.
  - **I propose also requiring it on `POST` and `DELETE /api/session`.** It prevents login-CSRF and logout-CSRF and costs T-010 one header. It's stricter than C-04's wording ("with a session cookie") → **Question 4.**
  - The guard runs before auth, so a forged write doesn't even get to the DB.
- **Default deny.** `requireAuth` is mounted on `/api/*`. Only `GET /api/health`, `GET /api/demo/actors`, `POST /api/session` and `DELETE /api/session` are allowlisted, so every route T-008 adds is protected automatically.
- **GC-13 API part.** `GET /api/projects/<uuid>/board` with no credentials → `401`, even though the route doesn't exist yet: auth runs before routing reaches a 404.
- **Wiring.** `app.ts` becomes `createApp({ db, config, now?, clientIp? })` and returns a typed `Hono<{ Variables: { identity: RequestIdentity } }>`.
  - `main.ts` builds `db` with `createDb()` and `config` with `loadAuthConfig(process.env)`, and passes the app to `start({ port, app })`.
  - The existing `app.test.ts` and `server.test.ts` switch to `createApp(testDeps)`. Their assertions stay the same: health stays public, `200 { ok: true }`.

### 7. `GET /api/demo/actors`
- Public. Returns `{ actors: Actor[] }` with `kind = 'person'` only, ordered by `displayName`, in C-01 shape (agents never appear).
- **Gated on `DEMO_MODE === 'true'`**, as is `POST /api/session`. When the flag is off, both return `404 NOT_FOUND`, so a non-demo deployment exposes no passcode endpoint at all.
- `GET` and `DELETE /api/session` and Bearer auth work regardless of the flag → **Question 5.**

### 8. Missing configuration (fail closed)
`loadAuthConfig(env)` throws `AuthConfigError`, which lists the *names* of the bad variables and never their values. `createApp` requires a config object, and `main.ts` crashes at startup when the config is bad. **There is no default secret anywhere.** The rules:
| Variable | Rule |
|---|---|
| `SESSION_SECRET` | Always required, at least 32 characters |
| `DEMO_PASSCODE` | Required, non-empty, when `DEMO_MODE=true` |
| `DEMO_MODE` | Only the exact string `true` enables demo sign-in |

Tests build configs with fictional values in code; `.env` is never read.

### 9. Tests first
All tests use `createTestDb()` and a fixture built inside the test, through Drizzle in core: org Meridian Labs (fictional), Ana Ríos and Kenji Sato (`person`), Status Agent (`agent`, owner Ana), and one token from `createAgentToken`. The clock is injected. File names contain `auth`, so `npm test -w apps/api -- auth` selects them.

| Test | Proves |
|---|---|
| core `auth.tokens.test.ts`: format regex; the stored row has `token_hash = sha256(plaintext)` and no column contains the plaintext; resolve OK → `{actor, kind:'token', scopes:['read']}`; revoked → `revoked`; unknown or malformed → `invalid`; `createAgentToken` on a person throws; nothing is logged (`console` spies) | AC4, AC6 |
| core `auth.actors.test.ts`: `listPersonActors` excludes agents and returns the C-01 shape (`Actor.parse`) | AC2, US-01 picker |
| api `auth.demo-actors.test.ts`: `200`, persons only, public; `404` when `DEMO_MODE` is off | AC2 |
| api `auth.session.test.ts`: correct sign-in → `204` and a `Set-Cookie` with `cg_session`, `HttpOnly`, `SameSite=Lax`, `Max-Age=43200`, `Path=/`, and `Secure` only when `secureCookies`; `GET /api/session` → `{ actor }`; wrong passcode, agent actorId and unknown actorId → identical `401` with no `Set-Cookie`; invalid body → `400`; tampered cookie → `401`; clock advanced 12 h + 1 s with the cookie re-sent → `401` (expiry inside the payload); `DELETE` → `204` with `Max-Age=0`, after which a jar without the cookie gets `401` | AC2 |
| api `auth.passcode.test.ts`: `passcodeMatches` true/false, and different lengths don't throw | AC2 constant time |
| api `auth.rate-limit.test.ts`: 10 wrong → each `401`; 11th, even with the correct passcode → `429 RATE_LIMITED` with `Retry-After`; another IP (injected `clientIp`) is unaffected; after the clock moves 10 min → allowed again; a success doesn't reset; unit tests for the limiter's pruning and cap; `defaultClientIp` ignores `x-forwarded-for` and `x-real-ip` when off Vercel and reads `x-real-ip` on Vercel | AC3 |
| api `auth.middleware.test.ts`: no credentials → `401` in C-02 body format; a valid Bearer resolves the agent identity (probe route that echoes `c.var.identity`); revoked Bearer → `401`; invalid Bearer plus valid cookie → `401`; valid Bearer plus no CSRF header on POST → not `403`; cookie plus POST without `X-CG-CSRF` → `403 FORBIDDEN`; cookie plus POST with the header → passes; GET doesn't need it | AC4, AC5 |
| api `auth.gc13.test.ts`: `GET /api/projects/<uuid>/board` with no credentials → `401`; wrong passcode → `401` and no cookie; correct → `204` plus cookie, then `GET /api/session` → `200`; `DELETE` → cookie cleared; the protected call again (without the cookie) → `401` | GC-13 API part |
| api `auth.config.test.ts`: a missing or short `SESSION_SECRET` throws; `DEMO_MODE=true` without `DEMO_PASSCODE` throws; the error message contains no values | §8 |
| api `auth.logging.test.ts`: across a full sign-in, a Bearer call and a failed call, no `console` output contains the passcode, the token plaintext or the cookie value | AC4, §5 Security |

The existing `app.test.ts` and `server.test.ts` are updated to use `createApp`, with unchanged assertions.

### 10. Dependencies
None. I'm using `node:crypto`, `hono/cookie` and `@hono/node-server/conninfo`, which are already installed and pinned, plus `zod` and `drizzle-orm` from core.

## Questions for plan review
1. Sign-out is stateless: a copied cookie stays valid for up to 12 h. Is that acceptable for R1 with fictional data, or do you want server-side revocation (a schema change, so a new ticket)?
2. The in-memory rate limiter is per serverless instance, so the effective limit is 10 × instances. Is that acceptable for R1, or do you want a durable limiter (needs a table)?
3. 429 needs an error code that C-02 doesn't list. I propose `RATE_LIMITED` (deviation). OK?
4. Should `X-CG-CSRF: 1` also be required on `POST` and `DELETE /api/session` (stricter than C-04), with Bearer requests exempt?
5. Gate `GET /api/demo/actors` and `POST /api/session` on `DEMO_MODE=true` (otherwise `404`)? This means Vercel must set `DEMO_MODE=true`.
6. `RequestIdentity.kind` is the credential kind (`session` | `token`), and person sessions get an internal `write` scope. OK for T-008?

## Plan review decisions applied
| Item | Applied as |
|---|---|
| Q1 stateless sign-out | Accepted. Ops note in `apps/api/src/auth/config.ts` header: a copied cookie stays valid until `exp` (≤ 12 h); rotating `SESSION_SECRET` revokes every session. |
| Q2 per-instance limiter | Accepted. "10 × warm instances, resets on cold start" caveat in the `rate-limit.ts` header comment and under Deviations. |
| Q3 `RATE_LIMITED` / 429 | Built (`errors.ts`, `routes.ts`), with `Retry-After`. Deviation. |
| Q4 CSRF on `POST`/`DELETE /api/session` | Built; Bearer exempt. Deviation. |
| Q5 `DEMO_MODE` gate | `GET /api/demo/actors` and `POST /api/session` → `404 NOT_FOUND` unless `DEMO_MODE=true`. Deviation. |
| Q6 / F1 `kind` | TSDoc on `RequestIdentity.kind`: credential kind, NOT actor kind; log `actorKind` from `identity.actor.kind`. |
| F2 `Secure` | `secureCookies = NODE_ENV==='production' \|\| VERCEL==='1'`; one config test for each. |
| F3 client IP | On Vercel, a missing `x-real-ip` → `{ ip: 'unknown', anomaly: 'missing_x_real_ip' }`; routes put it on `c.set('clientIpAnomaly', …)` (no logging, per F5). `::ffff:a.b.c.d` normalised. Tested. |
| F4 allowlist | `PUBLIC_ROUTES` is an exact `Set` of `"METHOD /path"`. Tests: `/api/session/x`, `/api/demo/actors/extra`, `PUT /api/session` → `401`. |
| F5 logging | No logger in T-005. `requireAuth` does `c.set('authFailure', reason)`. Logging test asserts no passcode, token, cookie or secret reaches `console`, and that an outer middleware (T-008's logger stand-in) reads `authFailure`. |
| F6 placeholder secret | With `NODE_ENV=production` or `VERCEL=1`, a `SESSION_SECRET` equal to the `.env.example` placeholder (or containing `fake-`) is refused. Tested both ways; still allowed locally. |
| F7 `iat` / `exp` | `iat <= now + 60 s` and `exp - iat === 43200` enforced in `readSessionCookie`. Tested. |

## Done
- **Core `@cg/core/auth`** (new subpath export): `AuthProvider`, `RequestIdentity`, `AuthResult`, `Scope`, `CredentialKind`; `createAgentToken`, `resolveAgentToken`, `hashAgentToken`, `generateAgentToken`, `AGENT_TOKEN_RE`; `findActorById`, `listPersonActors`, `toActor`; `SessionRequest` (Zod body schema for `POST /api/session`).
- **API** `apps/api/src/auth/`: config (fail closed), C-02 error body, signed `cg_session` cookie with payload expiry, constant-time passcode, sliding-window failure limiter, client-IP resolver, demo `AuthProvider`, `csrfGuard` + default-deny `requireAuth`, demo routes. `createApp({ db, config, now?, clientIp? })` replaces the old module-level `app`; `start({ port, app })`; `main.ts` builds `db` via `createDb({ url: DATABASE_URL })` and `config` via `loadAuthConfig(process.env)`.
- **GC-13 API part** passes (`auth.gc13.test.ts`).

**Changes from the plan (all small):**
- Session cookie verification uses `parseSigned` / `serializeSigned` from `hono/utils/cookie` (the same HMAC-SHA256 + `crypto.subtle.verify` code as `setSignedCookie`), so the provider works from plain `Headers`, with no Hono context. Checked in `node_modules/hono/dist/utils/cookie.js`: a malformed signature makes the key absent (not `false`), so both cases map to `invalid`.
- The socket address is read from `c.env.incoming.socket.remoteAddress` with safe narrowing instead of `@hono/node-server/conninfo`, which throws when `c.env` is empty (`app.request()` in tests).
- `SessionRequest` lives in core so the API validates with Zod without a new direct `zod` dependency.
- Test files: `demo-actors` cases are in `auth.session.test.ts`; core actor tests are in `auth.tokens.test.ts`. `server.test.ts` gained one extra case (sign-in over a real socket); existing assertions unchanged.
- `src/index.ts` in core is untouched (the subpath export is enough).

## Files changed
- Core: `packages/core/package.json` (`./auth` export), `packages/core/src/auth/{types,actors,tokens,session-request,index}.ts`, `packages/core/src/auth/auth.tokens.test.ts`
- API: `apps/api/src/{app,server,main}.ts`, `apps/api/src/{app,server}.test.ts`, `apps/api/src/auth/{config,errors,session,passcode,rate-limit,client-ip,demo-provider,middleware,routes,test-fixture}.ts`, `apps/api/src/auth/auth.{session,passcode,rate-limit,middleware,gc13,config,logging}.test.ts`
- `docs/LEARNINGS.md` (L-012), `reports/T-005-impl.md`

## Interfaces created or changed
- `@cg/core/auth` as listed above. `RequestIdentity = { actor: Actor; kind: 'session'|'token'; scopes: readonly ('read'|'write')[] }`. Sessions get `['read','write']`, tokens their row scopes (`['read']`).
- `createAgentToken(db, { actorId, now? }) → { tokenId, token }` for the T-006 seed. It throws unless the actor is an agent. The seed CLI prints `token` once.
- `apps/api`: `createApp(deps): Hono<AppEnv>`, where `AppEnv.Variables = { identity, authFailure, clientIpAnomaly }`. T-008 mounts its routes on this app; they are protected by default. `start({ port, app })`.
- `main.ts` now needs `DATABASE_URL` and a valid `SESSION_SECRET` (plus `DEMO_PASSCODE` when `DEMO_MODE=true`) at startup.

## Deviations from spec
- **C-02:** new error code `RATE_LIMITED` / `429` (with `Retry-After`) for the passcode limit. Approved in plan review Q3; needs folding into the C-02 table.
- **C-04:** `X-CG-CSRF: 1` is also required on `POST` and `DELETE /api/session` (not only on cookie-authenticated writes); Bearer requests are exempt. Approved Q4.
- **C-04:** `GET /api/demo/actors` and `POST /api/session` return `404 NOT_FOUND` unless `DEMO_MODE=true`. Vercel must set `DEMO_MODE=true`. Approved Q5.
- **C-04 rate limit:** in memory and per instance, so the effective limit is 10 × warm instances and resets on cold start. Approved Q2.
- **C-04 sign-out:** stateless; a copied cookie stays valid until `exp` (≤ 12 h). Rotating `SESSION_SECRET` revokes all sessions. Approved Q1.

## Self-verification
| Check | Command | Result |
|---|---|---|
| Full verify | `scripts/verify.sh` | `verify: OK` (structure, secrets, protected paths, typecheck, lint + prettier, tests: core 31 passed / 1 skipped, api 44 passed, mcp 2 passed; build; e2e 1 passed) |
| Ticket check | `npm test -w apps/api -- auth` | 7 files, 41 passed |
| Core auth | `npm test -w packages/core -- auth` | 1 file, 9 passed |

## Open issues
- `npm run dev -w apps/api` now needs `DATABASE_URL` (by design `createDb` has no silent PGlite fallback). Update the CLAUDE.md "Run locally" line, or T-006 adds a local-dev path.
- `HEAD /api/health` gets `401` (the allowlist is an exact `GET`). Harmless; say if you want `HEAD` allowed.
- `apps/api/src/auth/test-fixture.ts` isn't a `*.test.ts`, so `tsc -p tsconfig.build.json` emits it into `dist/`. It's harmless (it only imports `@cg/core/testing`), but T-008 could exclude it.
- L-012 might clash with an entry number from the parallel T-004 branch at merge.

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)
- L-012: a file-level `afterEach` closed a DB twice, and the logging observer was registered after `requireAuth`, so it never ran on the 401. Both were caught by running the tests. Fixed by moving the passcode test into its own file and wrapping the app from outside.

## Cost
- see ledger

---

# Round 2 (FIX, from `reports/T-005-review.md` round 1)

## Plan
Fix review findings 1, 2, 4, 5 and 7 only. Findings 3 (C-02 `INTERNAL` handler) and 6 (merge order with T-004) are handed off and untouched. Tests come first for each behavior change: `openDb` (3 paths plus the startup path), and `HEAD` on the allowlist.

## Changes
| Finding | Change | Test |
|---|---|---|
| 1 (major) local dev doesn't start | New `apps/api/src/db.ts` `openDb(env, log?)`: with `DATABASE_URL` → `createDb({url})` (migrations stay a deploy step). Else, if `DEMO_MODE==='true'`, `NODE_ENV!=='production'` and `VERCEL!=='1'` → `createPgliteDb()` + `migrate()`, and it logs one line, `db: in-memory PGlite, empty until seeded (T-006)`. Otherwise it throws (fail closed). `main.ts` uses it. `CLAUDE.md` "Run locally" now reads `SESSION_SECRET=<any 32+ chars> DEMO_MODE=true DEMO_PASSCODE=<any> npm run dev -w apps/api` (placeholders only), with a note to run `db:migrate` first when `DATABASE_URL` is set. | `apps/api/src/db.test.ts`: URL path (fake URL, `postgres` doesn't connect until the first query, no notice); PGlite dev path plus the **main.ts startup path** (`loadAuthConfig` → `openDb` → `createApp` → `GET /api/health` 200 `{ok:true}`, and `GET /api/demo/actors` 200 `{actors:[]}`, which proves the migrations ran); throws without a URL for production, Vercel and demo-off (3 cases). |
| 2 logging test name | Renamed to `sets authFailure on the context for the outer logger (undefined on success, "invalid" on a bad bearer)`, with a comment that the console half is only a regression guard. No assertions changed. | same test |
| 4 `HEAD /api/health` → 401 | `requireAuth` maps `HEAD` to `GET` when building the allowlist key. | `auth.middleware.test.ts`: `HEAD /api/health` → 200; `HEAD /api/session` (protected GET path) → 401 |
| 5 fixture in `dist/` | A rename can't get it into the existing `*.test.ts` exclude: vitest would collect `*.test.ts` and fail on a file with no tests. So I added a narrow exclude, `src/auth/test-fixture.ts`, to `apps/api/tsconfig.build.json`. | `npx tsc -p apps/api/tsconfig.build.json --listFilesOnly` no longer lists `test-fixture.ts` (13 `apps/api/src` files, all production). A stale `dist/auth/test-fixture.js` from round 1 stays on disk because `tsc` doesn't clean, and `dist/` is gitignored. |
| 7 timing comment | Now reads: "Both checks always run (no short-circuit), and either failure gets the same body." `Promise.all` is kept. | n/a |

Also changed: `apps/api/vitest.config.ts` `testTimeout: 30_000`. With the new PGlite-booting test file, `auth.tester.test.ts`'s first test (which builds a PGlite template) timed out at the 5 s default under parallel load. It passed alone. No assertions changed. See L-013.

## Self-verification (round 2)
| Check | Command | Result |
|---|---|---|
| Full verify | `scripts/verify.sh` | `verify: OK` (typecheck, lint + prettier, core 31 passed / 1 skipped, api 11 files / 56 passed, mcp 2, build, e2e 1) |
| Ticket check | `npm test -w apps/api -- auth` | 8 files, 48 passed |
| API workspace | `npm test -w apps/api` | 11 files, 56 passed |
| Build excludes fixture | `npx tsc -p apps/api/tsconfig.build.json --listFilesOnly` | `test-fixture.ts` not listed |

## Hand-offs to T-008
- **Acceptance item:** the request log line contains no secrets. For the same requests as `auth.logging.test.ts` (good and bad passcode, session cookie, good and bad bearer), the line T-008's logger writes must not contain any value in that test's secret list: `TEST_PASSCODE`, `'wrong-passcode-123'`, the agent token plaintext, the cookie value and `TEST_SECRET`. Reuse that list.
- Finding 3: the shared `onError` should return the C-02 `INTERNAL` body instead of Hono's plain-text 500.

## Deviations from spec
- none in round 2

## Mistakes and fixes
- L-013: a new PGlite test file pushed an existing first test over vitest's 5 s timeout; there was also a stale `dist/` artifact.

---

# Round 3 (FIX, from `reports/T-005-security.md` round 2: findings 1 and 3)

## Plan
Fix security finding 1 (medium, rate-limit race) and finding 3 (low, local dev inferred from a missing `NODE_ENV`). Lows 2, 4, 5 and 6 are handed off (D-010 / OIDC / T-008) and not touched. Tests: a 20-way parallel wrong-passcode test, a `release` unit test, and fail-closed cases for each missing local-dev condition in config and `openDb`.

## Changes
| Finding | Change | Test |
|---|---|---|
| 1 (medium) rate-limit race | `routes.ts`: right after `limiter.check(ip)` passes, and **before the first `await`**, the handler calls `limiter.recordFailure(ip)` to reserve the attempt. Every failure path (400, 401, or a throw) keeps it counted. On success the handler calls `limiter.release(ip, attempt)` before issuing the cookie. `rate-limit.ts`: `recordFailure` now returns its timestamp. The new `release(key, at)` removes exactly one entry with that timestamp, or does nothing if it already left the window. The two old post-await `recordFailure` calls were removed. | `auth.rate-limit.test.ts`: **20 parallel wrong attempts** (`Promise.all` over `app.request`) from one IP → exactly 10 × `401` and 10 × `429` (asserts `≤ 10` and `= 10`), then a correct sign-in → `429`. New: 15 sequential correct sign-ins never lock out, then 10 wrong → 401, then 429. `createFailureLimiter` `release` unit test. The existing tests (10 failures → 429, window reopens, malformed counts, a success doesn't reset the counter) pass unchanged. |
| 3 (low) dev mode by inference | `config.ts`: new `isLocalDev(env)` = `CG_LOCAL_DEV==='1'` AND `DEMO_MODE==='true'` AND no `DATABASE_URL` AND `VERCEL!=='1'` AND `NODE_ENV!=='production'`. `loadAuthConfig` treats everything else as strict: `Secure` cookie, and the placeholder or any `fake-` secret is refused. `db.ts` `openDb` uses the same predicate for PGlite and throws otherwise. `.env.example` adds `CG_LOCAL_DEV=1` with a comment and comments out `DATABASE_URL` (fake value kept), so a copied file runs in local dev. `CLAUDE.md` "Run locally" now starts with `CG_LOCAL_DEV=1`. | `auth.config.test.ts`: 6 fail-closed cases (CG_LOCAL_DEV missing with NODE_ENV unset, not exactly `"1"`, DEMO_MODE off, DATABASE_URL set, VERCEL=1, NODE_ENV=production), each → `secureCookies: true` and the placeholder refused. The local-dev cases now pass `CG_LOCAL_DEV: '1'`. `db.test.ts`: the dev env has `CG_LOCAL_DEV: '1'`, plus 2 new throw cases (missing, `'yes'`). |

Trade-off: concurrent sign-ins from one IP now share the 10-slot budget while they're in flight. 11+ simultaneous *correct* sign-ins from one IP would see `429` for the extras until the earlier ones finish. For a human demo this doesn't matter, and it is what closes the race.

## Self-verification (round 3)
| Check | Command | Result |
|---|---|---|
| Full verify | `scripts/verify.sh` | `verify: OK` on the 2nd run (typecheck, lint + prettier, core 31 passed / 1 skipped, api 11 files / 67 passed, mcp 2, build, e2e 1). The 1st run failed only on the unrelated `packages/core` `createTestDb` cold-start timing assertion (3396 ms > 3000 ms). That package is untouched; see L-014. |
| API workspace | `npm test -w apps/api` | 11 files, 67 passed |
| Ticket check | `npm test -w apps/api -- auth` | 8 files, 57 passed |
| Parallel rate limit | in `auth.rate-limit.test.ts` | 10 × 401 / 10 × 429 |

## Deviations from spec
- **New config variable `CG_LOCAL_DEV`** (not in SPEC §5). `CG_LOCAL_DEV=1` is required (with `DEMO_MODE=true`, no `DATABASE_URL`, not Vercel, `NODE_ENV` not production) for in-memory PGlite, a non-`Secure` cookie, and the `.env.example` placeholder secret. Without it, all three fail closed. SPEC §5 should list it as a dev-only variable.
- `.env.example`: `DATABASE_URL` is now commented out (fake value kept) so the copied file runs in local dev.

## Mistakes and fixes
- L-014: I drafted a parallel-success test that contradicts the reservation design, and caught it before running it. There was also a one-off core timing flake.
