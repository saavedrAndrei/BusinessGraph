# T-008 test report (round 1)

- Agent: tester · Branch tested: t008-api-routes · Commit: see git log · Date: 2026-12-07
- Verdict: PASS

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| AC1 action route + 4 read routes per C-02/C-03; unknown action → 404 | PASS | Impl tests `routes.actions/reads.test.ts` read critically; mine: `__proto__`, `constructor`, `toString` → 404 envelope (not 500); GET on action route and POST on read route → 404. Read routes return schema-valid bodies (existing tests). |
| AC2 error envelope + HTTP codes, no stacks | PASS | `routes.tester.test.ts` reaches 401, 403 (CSRF and agent), 404, 400, 409, 422 over HTTP. Each body has exactly `{ok,error}` with a string `code` and `message`, and no stack or path text. 500 is covered by the impl test: a throwing tx gives the generic body and the secret message is absent from body and log. |
| AC3 agent 403 on every action; read scope on read routes | PASS | Agent token → 403 on item.create/rename/move/delete, unknown name, malformed body and a 17 KiB body (impl GC-09 test). Mine: agent reads in-scope lane and history → 200, and the out-of-scope ones → 404. |
| AC4 log line per request with 6 fields, no secrets | PASS | Mine: 5 requests (401, 404, 404, 403, 404) → 5 lines with all 6 fields. The serialized lines contain no agent token, cookie value, passcode or session secret. The impl test also covers 500, sign-in and a throwing sink. |
| AC5 API tests on seeded PGlite cover the GC cases at HTTP level | PASS | `npm test -w apps/api` → 98 passed, 1 skipped (the Postgres test needs `TEST_DATABASE_URL`). |

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| GC-05 | PASS | Impl test: Kenji's move and create in Amara's lane → 403 FORBIDDEN; the item row and event count are unchanged. |
| GC-06 | PASS | Impl test: delete done → 422 `done_items_cannot_be_deleted`; move to now → 200; history lists both moves. |
| GC-07 | PASS | Impl test: stale version → 409 VERSION_CONFLICT; exactly one new event. Mine: the 409 has the envelope. |
| GC-09 (HTTP) | PASS | Agent 403 on every action. Bearer needs no CSRF header (agent reaches its 403, and reads give 200). The MCP half belongs to T-009. |
| GC-10 | PASS | Agent lists only Harbor Ops Rollout; the Internal Tools board is 404 with a body identical to a random id. Mine adds the lane and history routes as the agent: raw text identical to random ids. |
| GC-13 | PASS | No cookie → 401; wrong passcode → 401 with no Set-Cookie; sign-in → 200 board; sign-out → 401. |

D-016 byte-identical: raw response text is equal for hidden vs random ids on item.rename (person), lane, history and board (person and agent). Cross-org hiding is covered only as far as the seed goes: the seed has one org, so a second org was not testable here.

CSRF: a cookie write without `X-CG-CSRF` → 403 with the envelope. Bearer is exempt.

## Regression
- `scripts/verify.sh` → `verify: OK` (typecheck, lint, test, build, e2e) on the implementer's commits.
- `npm test -w apps/api` ×3 → 3/3 green (98 passed, 1 skipped each, with my 8 new tests).
- `npm test -w packages/core` → 148 passed, 2 skipped.
- `npx eslint` and `prettier` on my new file → clean.

## Tests added
`apps/api/src/routes/routes.tester.test.ts`: 8 tests (envelopes, prototype names, D-016 raw text, agent scope reads, CSRF/Bearer, log hygiene).

## Failures for the implementer
None.

## Cost
- Model: Sonnet 5.5 · Cost: see ledger
