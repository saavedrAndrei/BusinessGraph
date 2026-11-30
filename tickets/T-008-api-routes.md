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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
