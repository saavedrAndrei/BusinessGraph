# T-008: API routes, error mapping and request logging

| Field | Value |
|---|---|
| Story | US-02..US-06, US-08 (HTTP) |
| Contracts | C-02, C-03; SPEC §5 observability |
| Depends on | T-005, T-006, T-007 |
| Risk | high (public surface) |
| Security-relevant | yes |
| Budget | $5 · max 3 rounds |
| Branch | t008-api-routes |

## Goal
The Hono API exposes the actions and reads over HTTP exactly as C-02/C-03 specify, with consistent errors and one log line per request.

## Acceptance criteria
- [ ] `POST /api/actions/:name` and the four read routes per C-02/C-03; unknown action → `404`.
- [ ] Error mapping to `{ ok:false, error:{ code, message, details? } }` and HTTP codes per C-02; no stack traces in bodies.
- [ ] Agent tokens get `403` on every action route; `read` scope allowed on read routes.
- [ ] Structured log line per request: method, path, actorId, actorKind, status, ms (no tokens, no passcode).
- [ ] API tests run against seeded PGlite and cover GC-05, 06, 07, 09 (HTTP part), 10, 13 at HTTP level.

## Golden cases that must pass
- GC-05, GC-06, GC-07, GC-09, GC-10, GC-13

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm test -w apps/api
```

## Out of scope
- MCP (T-009)
- Web (T-010+)

## Plan (written by the implementer before coding)
Full plan (route table, error table, log design, test map): `reports/T-008-impl.md` §Plan (round 1, plan only).
- Files to touch: new `apps/api/src/http/{errors,request-log}.ts`, `apps/api/src/routes/{actions,reads}.ts`, `apps/api/src/test-support/seeded-app.ts` (test-only); edit `apps/api/src/app.ts` (mount logger, routes, `onError`, `notFound`), `apps/api/src/auth/errors.ts` (re-export from `http/errors.ts`), `apps/api/src/main.ts`/`server.ts` (inject the console logger), `apps/api/tsconfig.build.json` (exclude the test fixture). No core changes.
- Approach: thin Hono layer. Auth stays in T-005 middleware; the action route calls `runAction` (core policy is authoritative) behind an HTTP agent/`write`-scope guard; read routes call `listProjects`/`getBoard`/`getLane`/`getItemHistory` behind a `read`-scope guard. One `STATUS_BY_CODE` map turns every C-02 code into its HTTP status. `app.onError` → `500 INTERNAL` generic body; `app.notFound` → `404 NOT_FOUND`. A `bodyLimit` (16 KiB) on the action route. The request logger is mounted first and takes an injected `log(line)` sink.
- Tests to write first: `apps/api/src/http/errors.test.ts` (pure), `apps/api/src/routes/routes.actions.test.ts`, `apps/api/src/routes/routes.reads.test.ts`, `apps/api/src/http/request-log.test.ts` (PGlite + `seedDemo`), `apps/api/src/routes/routes.postgres.test.ts` (skipped without `TEST_DATABASE_URL`).
- Plan review needed: yes (high risk, security-relevant) → reviewed by: reviewer (APPROVE, reports/T-008-review.md, PLAN mode)
