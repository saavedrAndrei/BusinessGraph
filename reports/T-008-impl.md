# T-008 implementation report (round 1, BUILD)

- Agent: implementer · Branch: t008-api-routes · Date: 2026-12-07
- Status: done (built from the approved plan, commit 5c6ad77; plan review `reports/T-008-review.md` APPROVE)
- The plan below is unchanged. Build results are in **Build (round 1)** at the end.

## Plan

### 0. What exists (read, not guessed)
- `app.ts`: `csrfGuard()` then `requireAuth(provider)` on `/api/*` (default-deny; `PUBLIC_ROUTES` exact-match list), `/api/health`, demo auth routes. **There is no request logger yet.** `auth.logging.test.ts` only uses a stand-in outer middleware that reads `authFailure`.
- `c.var.identity: RequestIdentity = { actor, kind: 'session'|'token', scopes }`. `kind` is the *credential* kind. The log's `actorKind` must come from `identity.actor.kind`.
- `runAction(ctx, actor, name, input)` never throws. Its check order: non-person → `FORBIDDEN` (even for unknown names), unknown name → `NOT_FOUND`, schema → `VALIDATION_FAILED` (details = `z.flattenError(...).fieldErrors`), then the transaction (`NOT_FOUND`/`FORBIDDEN`/`RULE_VIOLATION`/`VERSION_CONFLICT`). Unexpected errors → `INTERNAL` + `ctx.onInternalError(err)`.
- Queries return `QueryResult<T>` with codes `NOT_FOUND | VALIDATION_FAILED | INTERNAL` (no details). A non-UUID id → `NOT_FOUND`; a non-UUID `phaseId` → `VALIDATION_FAILED`. Hidden and missing give the same `'Not found'`.
- Hono `bodyLimit` is installed (`hono/body-limit`, `{ maxSize, onError }`).

### 1. Routes
All under the existing `csrfGuard` → `requireAuth` chain. None is added to `PUBLIC_ROUTES`. The ctx is `{ db, clock: now, onInternalError }` from `AppDeps`.

| Method + path | Params / query | Auth | CSRF | HTTP guard | Core call | `200` body |
|---|---|---|---|---|---|---|
| `POST /api/actions/:name` | `:name`; body `{ input }` | session **or** token (then 403 for agents) | `X-CG-CSRF: 1` for cookie requests; Bearer exempt (existing guard) | `actor.kind === 'person'` **and** `scopes.includes('write')`, else `403 FORBIDDEN` | `runAction(ctx, actor, name, body.input)` | `{ ok:true, result, eventId }` (core object passed through) |
| `GET /api/projects` | none | session or token | no (safe method) | `scopes.includes('read')`, else 403 | `listProjects(ctx, actor)` | `{ projects }` |
| `GET /api/projects/:projectId/board` | `?phaseId=` (optional; absent or empty string → no filter) | same | no | same | `getBoard(ctx, actor, projectId, { phaseId })` | `Board` |
| `GET /api/lanes/:laneId` | none | same | no | same | `getLane(ctx, actor, laneId)` | `LaneView` |
| `GET /api/items/:itemId/history` | none | same | no | same | `getItemHistory(ctx, actor, itemId)` | `{ item, events }` |

Action route order (matches core so the codes match):
1. Agent/`write` guard → 403. This runs before the body is read, so an agent never gets a 400 or 404 that leaks validation or name info (GC-09).
2. Unknown `:name` (`!Object.hasOwn(ActionInputSchemas, name)`) → `404 NOT_FOUND` "Unknown action". This reuses the core registry keys; I don't make a new list.
3. Body: `content-type` must be `application/json` (parameters like `; charset=utf-8` allowed), and the JSON must parse to an object with an `input` key. Otherwise → `400 VALIDATION_FAILED` with `details: { body: ['…'] }`.
4. `runAction` → map `ok:false` via `STATUS_BY_CODE`; `ok:true` → 200.

I don't redefine any Zod schema. Input validation is only core's `ActionInputSchemas` inside `runAction`. The HTTP layer only checks the `{ input }` envelope.

Read success bodies are core `result` objects as-is (C-03 shapes are not wrapped in `{ ok, result }`). Errors use the C-02 error body.

### 2. Error mapping
One module, `apps/api/src/http/errors.ts`. It holds `ErrorCode` (the C-02 codes, including `VERSION_CONFLICT`, `RULE_VIOLATION`, `RATE_LIMITED`), `errorBody()`, `STATUS_BY_CODE` and `jsonError(c, code, message, details?)`. `auth/errors.ts` becomes a re-export, so T-005 call sites don't change.

| Source | Condition | Code | HTTP | Body message / details |
|---|---|---|---|---|
| core action | `VALIDATION_FAILED` | `VALIDATION_FAILED` | 400 | core message; `details` = field errors |
| core query | `VALIDATION_FAILED` (bad `phaseId`) | `VALIDATION_FAILED` | 400 | core message |
| HTTP | malformed JSON, non-JSON `content-type`, missing body, body not an object or no `input` key | `VALIDATION_FAILED` | 400 | "Invalid request body"; `details: { body: [...] }` (no echo of the body) |
| HTTP `bodyLimit` | body > 16 KiB (largest valid input is ~1 KiB) | `VALIDATION_FAILED` | 400 | "Request body too large" (see Q1: C-02 has no 413) |
| T-005 middleware | no, invalid, expired or revoked credential | `UNAUTHENTICATED` | 401 | "Sign in required." (reason → log only) |
| T-005 CSRF guard | cookie write without `X-CG-CSRF: 1` | `FORBIDDEN` | 403 | "Missing CSRF header." |
| HTTP guard + core | agent or token on an action; missing `read` scope on a read | `FORBIDDEN` | 403 | |
| core action | not the lane owner | `FORBIDDEN` | 403 | core message |
| core action/query | missing **or** hidden object; non-UUID path id | `NOT_FOUND` | 404 | "Not found" (identical, D-016) |
| HTTP | unknown action `:name` (person caller) | `NOT_FOUND` | 404 | "Unknown action" |
| Hono `app.notFound` | unmatched path, authenticated | `NOT_FOUND` | 404 | "Not found" (an unauthenticated unmatched path gets 401 first: default-deny) |
| core action | `VERSION_CONFLICT` | `VERSION_CONFLICT` | 409 | core message |
| core action | `RULE_VIOLATION` | `RULE_VIOLATION` | 422 | core message; `details.rule` |
| T-005 | sign-in rate limit | `RATE_LIMITED` | 429 | unchanged |
| core | `INTERNAL` (caught in core) | `INTERNAL` | 500 | "Internal error" |
| Hono `app.onError` | any exception thrown in a route or middleware (including `HTTPException`) | `INTERNAL` | 500 | "Internal error". No stack, no `err.message` |

Wrong method on a known path (e.g. `GET /api/actions/item.create`) falls through to `notFound` → 404. I won't add 405 (C-02 has no code for it).

**Hidden = missing (D-016):** tests compare full response bodies and statuses with `toEqual` for: Ana on the Internal Tools board vs a random UUID vs `not-a-uuid`; the agent on Internal Tools; a hidden lane and a hidden item history vs random ids; Kenji `item.move` on Priya's item vs a random item id.

### 3. Agent tokens
- **Writes:** core `isWritingPerson` already returns `FORBIDDEN` for any non-person (the authoritative check). The HTTP guard (`actor.kind !== 'person' || !scopes.includes('write')` → 403) is belt and braces. It runs before name and body handling, so all four action names, an unknown name and a malformed body all give the same 403 for a token. A Bearer token on a write is CSRF-exempt (existing rule), so the token reaches the guard and gets 403, not a CSRF 403. Both are 403 FORBIDDEN either way.
- **Reads:** `read` scope is required (sessions have it). Project scoping is core `resolveReader` (agent → owner's memberships), so the Status Agent sees only Harbor (GC-10). The HTTP layer adds no filtering of its own.

### 4. Request log
- `apps/api/src/http/request-log.ts`:
  - `type RequestLogLine = { method, path, actorId: string|null, actorKind: 'person'|'agent'|null, status, ms, authFailure?, clientIpAnomaly?, errorName? }`
  - `type RequestLog = (line) => void`
  - `requestLogger(log)` middleware.
- It is mounted **first** (`app.use('*', …)` before `csrfGuard`, L-013). It reads `c.var.identity`, `authFailure`, `clientIpAnomaly` and `c.res.status` after `await next()`. So 401 (`requireAuth` short-circuit), 403 CSRF, 404 `notFound`, 429 and 500 (`onError` sets `c.res` before the outer middleware resumes) each get exactly one line. Health and public routes are logged too.
- `ms` comes from an injectable `performance.now`-style timer (`AppDeps.timer?`), so tests can assert it is a non-negative number.
- **What is logged:** only the fields above.
  - `path` is `c.req.path`: no query string, so `phaseId` is not logged. That is fine because it is not a secret.
  - The path is truncated to 256 chars.
  - The line is `JSON.stringify`'d, so attacker-chosen path text can't forge log lines.
- **Ids in paths:** they are random UUIDv7 object ids or action names, never credentials. Logging them is safe and needed for debugging. They are not personal data beyond what `actorId` already is.
- **Never logged:** headers (`authorization`, `cookie`, `x-cg-csrf`), request or response bodies (so no passcode and no item titles), `err.message` or stack. A Drizzle error message can contain query params such as titles, so only `err.name` is logged (as `errorName` via `onInternalError` / `onError`).
- **Default sink** (`main.ts`/`server.ts`): `(line) => console.log(JSON.stringify(line))`. `AppDeps.log?` defaults to that sink.
- **Tests** inject `log: (l) => lines.push(l)` and assert on the array. No `console` spy. One test runs sign-in, a cookie read, a Bearer read, a bad Bearer and a 500 probe. It then asserts that `JSON.stringify(lines)` contains none of: the passcode, the wrong passcode, the agent token, the cookie value, `SESSION_SECRET`, or a submitted title.

### 5. Tests first
Fixture: `apps/api/src/test-support/seeded-app.ts` (test-only, added to the `tsconfig.build.json` exclude). It does `createTestDb()` → `seedDemo(db, { now: DEMO_NOW })` → `createApp({ db, config: testConfig(), now: frozen, log: push, clientIp })`. It has helpers `session(actorKey)` (signs in through `POST /api/session`, returns the cookie) and `act(cookie|token, name, input)`.

| File | Covers |
|---|---|
| `http/errors.test.ts` (pure, no DB) | `STATUS_BY_CODE` is total over every C-02 code with the C-02 statuses; `errorBody` shape |
| `routes/routes.actions.test.ts` | AC1/2/3. **GC-05:** Kenji `item.move` on Amara's "Design berth planning screen" and `item.create` with Amara's laneId → both 403, Amara's lane and event count unchanged. **GC-06:** delete "Build data quality checks" → 422 `details.rule = done_items_cannot_be_deleted`, still done; move to `now` → 200; history (over HTTP) shows both moves. **GC-07:** move "Backfill 2025 shipments" ok, repeat with the old version → 409, one move event. **GC-09 (HTTP):** agent token on all 4 actions + an unknown name + a malformed body → 403, event count unchanged. Unknown action (person) → 404. Missing CSRF header → 403. Malformed JSON, `text/plain`, missing `input`, >16 KiB → 400 VALIDATION_FAILED. Schema failure → 400 with field `details`. Hidden vs missing item → identical 404. A forced 500 (a db whose `transaction` throws) → body exactly `{ok:false,error:{code:'INTERNAL',message:'Internal error'}}`, no `stack` or message text |
| `routes/routes.reads.test.ts` | AC1/3. **GC-10:** agent `GET /api/projects` → only Harbor Ops Rollout; agent board for Internal Tools → 404 equal to a random-id 404. **GC-13 (API part):** `GET /board` no cookie → 401; wrong passcode → 401 + no Set-Cookie; sign in → 200 board; `DELETE /api/session` → 401 again. Board `phaseId` filter keeps all lanes; bad `phaseId` → 400. Lane and history shapes parse with the core `BoardSchema`/`LaneViewSchema`/`ItemHistorySchema`. History of a deleted item works. Hidden = missing on all three id routes. A session can read too |
| `http/request-log.test.ts` | AC4: one line per request for 200, 401 (with `authFailure`), 403, 404, 500 and the public routes. `actorKind` comes from `actor.kind` (`agent` for the token). No secrets or titles in any line |
| `routes/routes.postgres.test.ts` | §6 below; `describe.skipIf(!process.env.TEST_DATABASE_URL)` |

That is three PGlite files. With the T-017 shared snapshot each costs about 135 ms cold, so L-012/L-014 don't apply. I'll still run the full `scripts/verify.sh`, not only the filter (L-016), and lint early (L-017).

### 6. Concurrency
- I will add **no transaction per request.** `runAction` already opens exactly one transaction per action with the lane `FOR UPDATE` lock and the clock read under the lock. Wrapping it again would nest (savepoint) or hold a pooled connection across auth and body parsing for no gain. Reads stay non-transactional, as T-007 designed.
- So the HTTP layer adds nothing to race safety. It must just not add a read-then-write outside core (it doesn't; it holds no state).
- `routes.postgres.test.ts` uses the same temp-database pattern as `actions.postgres.test.ts` (a `CREATE DATABASE` on `TEST_DATABASE_URL`, then migrate, `seedDemo`, drop). It sends 10 parallel `app.request` `item.move`s on Kenji's "Backfill 2025 shipments" with the same version. It asserts exactly one `200`, nine `409 VERSION_CONFLICT` and one new event. Then 10 parallel `item.create`s on Kenji's lane assert distinct contiguous positions.
- Without `TEST_DATABASE_URL` it is skipped, which is still the open TASKS gate.
- The temp-db helper is copied into the test file, because core doesn't export it (see Q4).

### 7. Dependencies
None. `hono/body-limit` ships with the installed Hono.

## Done
Plan round: plan only. Build round: see **Build (round 1)** below.

## Files changed
- `tickets/T-008-api-routes.md` (Plan section)
- `reports/T-008-impl.md` (this file)

## Interfaces created or changed (planned)
- `AppDeps` gets optional `log?: RequestLog`, `timer?: () => number`.
- `apps/api/src/http/errors.ts` exports `ErrorCode`, `errorBody`, `STATUS_BY_CODE`, `jsonError`.

## Deviations from spec
None planned. Two points need a call from the plan review (Q1, Q2).

## Questions for plan review
1. Oversized body: C-02 has no 413 code. I plan `400 VALIDATION_FAILED` "Request body too large" (16 KiB). Is that OK, or do we add a `PAYLOAD_TOO_LARGE`/413 deviation?
2. Malformed JSON and wrong content-type: I plan `400 VALIDATION_FAILED` (C-02 "input fails schema"; it matches T-005's sign-in route), not `500 INTERNAL` as the brief's list could be read. Confirm.
3. Internal-error logging: I plan to log only `errorName`, never `err.message` or stack, because Drizzle messages can carry query params (titles). Debugging is harder. Is that OK for R1?
4. Postgres race test: should I copy `withTempDb` into apps/api, or add one export line in core (`@cg/core/testing`)? I'd rather copy it to keep core untouched.

## Self-verification
| Check | Command | Result |
|---|---|---|
| verify.sh | `scripts/verify.sh` | not run (plan only, no code) |
| Ticket checks | `npm test -w apps/api` | not run (plan only) |

## Open issues
- The T-004 real-Postgres race test is still unverified (TASKS gate). The planned `routes.postgres.test.ts` needs `TEST_DATABASE_URL` to run.

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)
- None this round.

## Build (round 1)

### Plan-review answers applied
1. Body over 16 KiB → `400 VALIDATION_FAILED` "Request body too large" (no 413).
2. Malformed JSON or a non-JSON content-type → `400 VALIDATION_FAILED` "Invalid request body".
3. Internal errors log only `errorName` = `err.name`, plus `:SQLSTATE` when `err.code` is a 5-character SQLSTATE (`nameOf` in `http/errors.ts`). Never the message or stack.
4. The temp-database helper is copied into `routes.postgres.test.ts`. No core export added.

Reviewer minors: (1) the action route order is `writerGuard` → `knownName` → `bodyLimit` → envelope parse, and a test checks that an agent sending a 17 KiB body gets 403. (2) A core ctx is built per request with `onInternalError: (e) => c.set('errorName', nameOf(e))`, with no shared closure. A test checks that the 500 line has `errorName: 'Error'` and no message text. (3) The sink call is wrapped in `try {} catch {}`, and a test uses a throwing sink and still gets 200. (4) A test checks that an agent calling an unknown action name gets 403.

### Done
- `POST /api/actions/:name` plus the four C-03 read routes, behind the existing CSRF → auth chain. None of them is public.
- One error module (`STATUS_BY_CODE` covers every C-02 code plus `RATE_LIMITED`). `INTERNAL` always returns the same generic body. `app.onError` returns 500 with no message or stack. `app.notFound` returns 404.
- The request logger is mounted first and writes one line per request (`method, path, actorId, actorKind, status, ms` and optionally `authFailure`, `clientIpAnomaly`, `errorName`). The default sink writes one JSON line to stdout. `main.ts` needed no change because `createApp` defaults to the console sink.

### Files
- New: `apps/api/src/http/errors.ts`, `http/request-log.ts`, `routes/actions.ts`, `routes/reads.ts`, `test-support/seeded-app.ts` (test only, excluded from the build).
- New tests: `http/errors.test.ts` (3), `http/request-log.test.ts` (2), `routes/routes.actions.test.ts` (12), `routes/routes.reads.test.ts` (5), `routes/routes.postgres.test.ts` (1, skipped). 23 tests in total.
- Edited: `app.ts` (logger, routes, `notFound`, `onError`, `AppDeps.log`/`timer`), `auth/errors.ts` (now a re-export), `auth/middleware.ts` (the `errorName` variable on `AppEnv`), `tsconfig.build.json` (excludes `src/test-support/**`), `docs/LEARNINGS.md` (L-019).

### Golden cases covered (HTTP)
- GC-05: Kenji's move on Amara's item and his create in her lane both return 403. The item row and the event count don't change.
- GC-06: deleting a done item returns 422 with `done_items_cannot_be_deleted`. Moving it to now returns 200, and the history over HTTP shows the move.
- GC-07: the first move returns 200. A repeat with the stale version returns 409 `VERSION_CONFLICT`, and only one event is written.
- GC-09: an agent token gets 403 on all 4 actions, an unknown name, a malformed body and a 17 KiB body. No event is written.
- GC-10: the agent's `GET /api/projects` returns only Harbor Ops Rollout. Its request for the Internal Tools board returns a 404 identical to the one for a random id.
- GC-13 (API part): no cookie returns 401. A wrong passcode returns 401 with no Set-Cookie. After sign-in the board returns 200. After `DELETE /api/session` the cleared cookie gets 401.

### Self-verification
| Check | Command | Result |
|---|---|---|
| verify.sh (first run) | `scripts/verify.sh` | fail at typecheck: an `exactOptionalPropertyTypes` error in a test helper, plus a wrong stage literal and a `deletedAt` field that doesn't exist in the PG test. Fixed |
| verify.sh (second run) | `scripts/verify.sh` | fail at lint: 4 errors (void-returning arrow shorthands, unnecessary assertions). Fixed, and `prettier --write` run on `apps/api/src` |
| verify.sh (final) | `scripts/verify.sh` | **verify: OK**. core 148 passed / 2 skipped; api 90 passed / 1 skipped; mcp 2 passed; build ok; e2e 1 passed |
| api ×3 | `npm test -w apps/api` | 3/3 pass (15 files passed, 1 skipped; 90 tests passed, 1 skipped each run) |
| Real-PG race | `routes.postgres.test.ts` | skipped: `TEST_DATABASE_URL` is not set |

### Deviations from spec
None. The oversized-body and malformed-JSON codes follow the plan-review answers, which keep C-02's code list closed.

### Mistakes and fixes
- The request-log test started every request at once (an array of promises), so the log lines arrived out of order. The steps are now thunks awaited one at a time. Logged as L-019.
- First-run typecheck and lint errors (see Self-verification). Fixed without disabling any rule.

### Open issues
- The real-Postgres race over HTTP (and T-004's) is still unverified until a run has `TEST_DATABASE_URL` set.

## Cost
- see ledger
