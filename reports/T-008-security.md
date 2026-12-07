# T-008 security report (round 1)

- Agent: security reviewer · Date: 2026-12-07
- Verdict: **PASS** (0 high, 0 medium, 4 low)
- Scope: `git diff main...HEAD -- apps/api` (app.ts, http/errors.ts, http/request-log.ts, routes/actions.ts, routes/reads.ts, auth re-export), plus the core query/action paths it calls.

## Findings
| # | Severity | Area | Issue | Fix |
|---|---|---|---|---|
| 1 | low | DoS | `packages/core/src/queries/queries.ts:295-305` `getItemHistory` returns every event for an item with no cap. The same applies to `listProjects` and `getBoard`. Only a person with write access to the lane can grow an item's history, and there is no per-person write rate limit. At demo scale this is fine, but a scripted session could make one history response very large. | Add a hard cap (for example 500 events, with `truncated: true`) or cursor pagination in a later ticket. Consider a write rate limit per actor before public release. |
| 2 | low | Enumeration (D-016) | Bodies and statuses for hidden and missing objects are identical, and the tests check this with `toEqual`. Timing still differs a little: a non-UUID returns before any database call, a random UUID stops after one or two lookups, and a hidden object adds the lane and `canReadProject` queries. This is a hard-to-measure difference of a few queries. Projects visible to the actor are already listed, so the leak is small. | Accept for v1. If it matters later, run the same lookups on every path or add a fixed minimum response time. |
| 3 | low | Info disclosure | `routes/actions.ts:28-33` lets a person learn whether an action name exists (404 "Unknown action" vs. 400). Agents get 403 before the name is checked, so they learn nothing. The action names are public in C-02. | None needed. Note only. |
| 4 | low | Logging | `http/request-log.ts:42` logs `c.req.path`, which is chosen by the attacker. It is cut to 256 characters and JSON-escaped, so it cannot inject new log lines. The query string is not logged. The path carries no secrets by design, but a client that puts free text in a path would have it logged. | Keep it as is. Optionally log the matched route pattern (`c.req.routePath`) instead of the raw path. |

## Threats checked (with evidence)
- **Agent writes by any path.** `writerGuard` (`routes/actions.ts:20-26`) runs first. It requires `actor.kind === 'person'` and the `write` scope before the name check, the body limit or any parsing. Other methods (PUT, PATCH, DELETE, HEAD, OPTIONS) and trailing-slash paths under `/api/actions/*` have no route, so they get the 404 from `app.notFound` after `requireAuth`. Hono has no method-override middleware here. The only write path is core `runAction`, which applies its own policy check. **OK.**
- **Cross-lane writes by a person.** These are handled by core `runAction` policy. The HTTP layer passes only `c.var.identity.actor`, which comes from the server, never from the body. The tests show Kenji `item.move` on Priya's item gives the same 404 as a random id. **OK.**
- **Reads outside scope.** Every read route requires the `read` scope (`reads.ts:19-24`) and goes through core `resolveReader` and `canReadProject`. History for deleted items is authorized through the create event's `laneId`, and a missing lane gives 404. **OK.**
- **CSRF.** `csrfGuard` runs before auth on `/api/*` and requires `X-CG-CSRF: 1` on every non-safe method. Only requests with a `Bearer ` Authorization header are exempt, and the provider never falls back to the cookie when Bearer is present (accepted in T-005). A lowercase `bearer` does not bypass the check: CSRF is still required. **OK.**
- **Input.** Hono `bodyLimit` (16 KiB) runs before parsing. An oversized body or an overflow during streaming gives a generic 400. The content type must be `application/json`. Malformed JSON gives 400 `VALIDATION_FAILED`. Arrays, null and a missing `input` are rejected. Unknown names such as `__proto__` are blocked by `Object.hasOwn`. `JSON.parse` turns `__proto__` into an own property, and the core Zod schemas parse it out. Path ids and `phaseId` are checked as UUIDs in core: a malformed id gives 404 (D-016), and a malformed `phaseId` gives 400. **OK.**
- **Information leakage.** `jsonError` always sends `INTERNAL` with the fixed body. `app.onError` returns no message or stack. `nameOf` logs only `err.name` plus a 5-character SQLSTATE. Validation `details` use `z.flattenError().fieldErrors` (messages only, no echoed input). The logger is mounted first and records only method, path, actor id/kind, status, ms, authFailure, clientIpAnomaly and errorName: no headers, cookies, tokens, bodies or titles. If the log sink throws, the response is unchanged. **OK.**
- **Dependencies.** None are new (`hono/body-limit` ships with the installed Hono). `npm audit`: 0 high, 0 critical. The 4 moderate findings (esbuild through drizzle-kit, minimatch) are dev-only and were already present.
- **Constitution.** No per-person metrics, scores or rankings were added. `actorId` in the request log is operational audit, not a metric.

## Checklist
- [x] Permissions enforced on the server, not only in the UI
- [x] Individuals protected: team-level by default, individual by consent (VISION §5)
- [x] Input validation and injection (SQL through Drizzle and Zod; no MCP output in this ticket)
- [x] Secrets: none in code, logs or client bundle
- [x] New dependencies reviewed (none added)
- [x] Audit: consequential actions are logged (core event log; one request line per call)

Not run: `scripts/verify.sh` (the test report covers it). No live exploit run: this was a static review plus a check of the tests.

## Cost
- see ledger
