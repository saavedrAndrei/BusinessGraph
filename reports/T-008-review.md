# T-008 review report (round 1, PLAN mode)

- Agent: reviewer (fresh context: read only the ticket, the plan, the spec sections and existing code) · Date: 2026-12-07
- Verdict: **APPROVE** (with 4 minor suggestions; nothing here is costly to undo)

Read: ticket Plan, `reports/T-008-impl.md`, SPEC C-02/C-03/C-04, §5 Observability, GC-05..GC-13 rows, `apps/api/src/app.ts`, `auth/middleware.ts`, core `run-action.ts`, `actions/index.ts`, `auth/types.ts`/`tokens.ts`, `testing/index.ts`.

## Answers to the implementer's questions
1. **Oversized body → `400 VALIDATION_FAILED` "Request body too large".** Keep it. C-02 is a closed code list that T-009/MCP mirror, and a new 413 would change the contract for a case no legitimate client hits (largest valid input is about 1 KiB). Record it as an interpretation in the report, not as a deviation.
2. **Malformed JSON or wrong content-type → `400 VALIDATION_FAILED`.** Confirmed. The envelope fails the input schema, which is C-02's 400. It also matches T-005's sign-in route. `500` would be wrong because it isn't a server fault and it would pollute the error logs.
3. **Log only `errorName` on internal errors.** Confirmed for R1. DB messages can carry titles or params, and §5 fixes the log fields. Suggestion: also log a stable `errorCode` when the error has a string `code` property (for example the Postgres SQLSTATE `23505`), because it helps debugging and carries no data.
4. **Copy the temp-db helper into `apps/api`.** Keeps core untouched. Exporting it isn't one line anyway: `withTempDb` lives in a core test file, not in `@cg/core/testing`, so it would have to move. About 20 lines of duplication in a skipped test is fine. Open a follow-up if a third copy shows up.

## Checklist (plan vs. contracts)
- **Routes:** all 5 match C-02/C-03 in method, path and body shape. Read bodies are unwrapped core results, as C-03 specifies, and errors use the C-02 body. Unknown `:name` returns 404 using core `ActionInputSchemas` keys (exported via `@cg/core/actions`). No Zod schema is redefined; the HTTP layer only checks the `{ input }` envelope. ✔
- **Error mapping:** `STATUS_BY_CODE` covers all 8 C-02 codes. `onError` gives a generic 500 and `notFound` gives 404. No `err.message` or stack in any body, and the forced-500 test asserts the exact body. ✔
- **Hidden = missing (D-016):** the tests compare full bodies with `toEqual` on board, lane and history, plus the action case. ✔
- **Agents blocked in core:** `runAction` checks `isWritingPerson` first, even for unknown names. The HTTP guard is extra (belt and braces), and it runs before name and body handling, so a token gets a 403 no matter what it sends. Sessions have `['read','write']`, and tokens are DB-constrained to `['read']`, so `scopes.includes('write')` is coherent. ✔
- **GC-10 scope:** agent scoping comes from core `resolveReader` (the owner's memberships), and HTTP adds no filtering of its own. ✔
- **CSRF:** the plan reuses the T-005 `csrfGuard` unchanged. Bearer is exempt, and a Bearer write still gets 403 from the guard or core. No route is added to `PUBLIC_ROUTES`. ✔
- **Log:** the line has the 6 §5 fields (plus `authFailure`, `clientIpAnomaly`, `errorName`). The logger is mounted first, so 401, 403 (CSRF), 404, 429 and 500 each get one line. `actorKind` comes from `actor.kind`, not from the credential kind. The path is taken without the query string, truncated, and written with `JSON.stringify`. The secret-absence test checks the passcode, wrong passcode, token, cookie, `SESSION_SECRET` and a title. The logger is injected through `AppDeps.log`. ✔
- **Test map:** AC1–AC5 and GC-05, 06, 07, 09 (HTTP part), 10 and 13 (API part) each map to a named test file and case. ✔
- **Scope:** the work stays in `apps/api` with zero core changes. The re-export in `auth/errors.ts` keeps T-005 call sites stable. ✔
- **Downstream:** the plan fits T-009, which consumes C-02 codes and C-03 bodies unchanged.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | plan §1 step 1 / planned `routes/actions.ts` | The plan says the agent guard runs "before the body is read", but `bodyLimit` is listed as route middleware. If `bodyLimit` is mounted ahead of the guard, an agent sending more than 16 KiB gets `400` instead of `403`. That small inconsistency is visible to the caller. | Order the chain as guard → unknown-name check → `bodyLimit` → envelope parse. Add a GC-09 case for an agent sending a 17 KiB body, expecting 403. |
| 2 | minor | plan §4 (`errorName` via `onInternalError`) | If `onInternalError` is a closure shared through `AppDeps`, `errorName` could attach to the wrong request under concurrency. | Build the core ctx per request, with `onInternalError: (e) => c.set('errorName', nameOf(e))`. Assert in the request-log test that the 500 line carries `errorName` and no message text. |
| 3 | minor | plan §4 default sink | A throwing or misbehaving sink inside the logger's post-`next()` code would turn a served response into a 500, or lose the line. | Wrap the `log(line)` call in `try {} catch {}`. Logging must never change the response. |
| 4 | minor | plan §2 (unknown action vs. hidden) | "Unknown action" and "Not found" are both 404 but have different messages. That's fine, because an action name isn't an object and D-016 doesn't apply. Still, make sure the HTTP unknown-name check never runs for a non-person, which the plan already orders correctly. | No change needed. Keep the test that an agent calling an unknown name gets 403, not 404 (already planned). |

## Checks
- [x] Matches the ticket's acceptance criteria and contracts (plan level)
- [n/a] Plan vs. what was built (plan mode, no code yet)
- [x] No out-of-scope changes planned (apps/api only, core untouched)
- [x] No weakened or deleted tests (none touched)
- [x] Error, empty and permission states handled (401, 403, 404, 400, 409, 422, 429 and 500 all mapped and tested)
- [x] No secrets, real names or client data (fictional seed only)

Not verified (plan mode): Hono's `onError` → outer-middleware `c.res` ordering, and how `bodyLimit` behaves with chunked bodies. The planned 500 and 400 tests will confirm both in code review.

## Cost
- see ledger
