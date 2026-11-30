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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
