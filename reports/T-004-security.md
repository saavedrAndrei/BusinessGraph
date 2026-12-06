# T-004 security report (round 2)

- Agent: security reviewer · Date: 2026-12-06
- Scope: final state of branch `t004-actions-policy-events` (`git diff main...HEAD`). I focused on `packages/core/src/actions/`, `src/policy/write-policy.ts` and the `packages/core/package.json` exports, and read the impl, review (round 2) and test reports for their claims.
- Verdict: **PASS** (0 high, 0 medium, 4 low)

## Threat model walk-through
| Threat | Result | Evidence |
|---|---|---|
| A signed-in person changes another person's lane | Blocked | `loadWritableLane` (`run-action.ts:82-90`) checks lane org, then project membership, then `canWriteLane` (owner only, `write-policy.ts:42-44`). Every handler goes through it before any lock or write. Leads get no extra rights (`policy.test.ts:88`). |
| An agent writes (D-008) | Blocked | `isWritingPerson` runs first (`run-action.ts:346`), before the name lookup, schema check and any transaction. It re-reads the actor row and requires `kind='person'` and a matching `orgId`, so a forged `{kind:'person'}` for an agent row, an unknown id, a non-UUID id or another org's id all get FORBIDDEN (`policy.test.ts:32,42,52`). Unknown action names also get FORBIDDEN for agents. |
| A non-owner probes stage or version | Blocked | FORBIDDEN (step 5) comes before the lock, the rules (step 7) and the conditional write (step 8). Tests: `policy.test.ts:130` (done-delete → FORBIDDEN, not RULE_VIOLATION) and `:138` (stale version → FORBIDDEN, not VERSION_CONFLICT). |
| A non-member probes whether hidden items, lanes or phases exist | No leak | One `notFound()` factory gives the same code and message with no `details` (`errors.ts:20`). Missing item, item in another org and item in a project the caller isn't a member of all end at `notFound()` (`run-action.ts:84-85,110,114`). Tests: `policy.test.ts:104,120`. A phase in another project and a missing phase return the same `phase_not_in_project` rule (`:187-192`), and only the lane owner can get that far. No error `details` echo stored data. The only `details` are Zod field errors about the caller's own input and `{rule}`. |
| A malicious item title | Treated as data | `ItemTitle = z.string().trim().min(1).max(200)` inside `strictObject` schemas, so extra keys are rejected. The title is stored literally, with no HTML handling in core (GC-12). All SQL goes through Drizzle builders or `sql` template parameters (`run-action.ts:131`, `done-at.ts:26-28`). The only `sql.raw` calls are in Postgres-gated tests, with a generated DB name (`actions.postgres.test.ts:19,31`). |
| Concurrent requests race the version check | Sound by design; unverified on real PG | Lock order is always lane → item (`:111-113`). The clock is read once, after the lane lock (`:100`). Writes are conditional on version (`:232,254,280`), and 0 rows → VERSION_CONFLICT. The item is re-read under the lock and its `laneId` is re-checked (`:114`). Every in-transaction failure throws, so the transaction rolls back. The event insert and the `lane.last_updated_at` bump are in the same transaction as the state change (`:138-160`), so the log can't disagree with the state unless a commit fails partway, which Postgres rules out. |
| Surveillance (VISION §5) | None | No counts, scores, rankings or per-person aggregates were added. Events store `actorId` as the audit trail (C-06) and nothing else about the person. Payloads match the C-06 shape and are checked by `EventPayload.parse` before the insert (`:156`). |
| Internal error leakage | None | Unexpected errors become `{code:'INTERNAL', message:'Internal error'}` with no details. The raw error goes only to `ctx.onInternalError` (`:360-364`). |
| DB code in the web bundle | None | The root `@cg/core` adds only `actions/schemas.js`, which imports zod and ontology types only. `runAction`, `deriveDoneAt` and the policy helpers are reachable only through `@cg/core/actions` (`package.json` exports, `actions/index.ts`). |

## Findings
| # | Severity | Area | Issue | Fix |
|---|---|---|---|---|
| L1 | low | Concurrency (`actions.postgres.test.ts`, `run-action.ts:93-116`) | Real-Postgres race safety is **unverified**: the PG test was skipped because `TEST_DATABASE_URL` isn't set. PGlite runs one connection at a time, so it can't exercise `FOR UPDATE` contention. The design is sound, so the risk is low. Possible abuse once writes are exposed: two tabs or double-submits racing could, if the locking were wrong, give duplicate positions or a lost update. A lost update can't cross lanes. | **Gate for T-008:** before writes are exposed over HTTP, run `TEST_DATABASE_URL=… npm test -w packages/core -- actions.postgres` against real Postgres, record the output in a report, and tighten the position assertion to `[0,1,2,3]` (review m2). Don't tick the concurrency claim before then. |
| L2 | low | TOCTOU (`run-action.ts:346`, `write-policy.ts:19-39`) | `isWritingPerson` runs outside the transaction, and the membership read inside it takes no lock. If an actor's kind, org or membership changes during an action, that one in-flight write can still commit. The window is milliseconds, and R1 has no path to revoke a member or change an actor's kind. | When membership revocation ships, do the actor and membership check inside the transaction, or use `FOR SHARE` on the `project_member` row. |
| L3 | low | Logging (`run-action.ts:51,362`) | `onInternalError` receives raw driver errors. Those can include SQL parameters such as item titles (user content) and constraint names. Fine in core, but T-008 must not send them to clients or to logs that leave the box. | T-008: log only the error class, code and request id, plus the stack server-side. Never echo the error in responses. Never log cookies, tokens or passcodes next to it. |
| L4 | low | Input hardening (`schemas.ts:10`) | `.trim()` removes whitespace but not zero-width or bidi control characters. A title of only U+200B passes `min(1)` and shows as an empty card, and bidi overrides can make a title look different from what's stored. Not injection, since titles stay data under GC-12. | Optional: reject titles that are empty after removing `\p{Cf}`, or strip bidi overrides (U+202A–202E, U+2066–2069). The web layer must keep rendering titles as text, never as HTML. MCP must return titles only inside JSON fields. |

## Checklist
- [x] Permissions enforced on the server, not only in the UI: owner-only writes and person-only actors, checked in core before any state change. Agents get FORBIDDEN for every name.
- [x] Individuals protected (VISION §5): no per-person metrics. `actorId` appears only in the audit event.
- [x] Input validation and injection: strict Zod schemas, trimmed and length-limited titles, parameterized SQL only, titles stored literally.
- [x] Secrets: none in code, tests or fixtures. Fixtures use fictional names (C-07). `TEST_DATABASE_URL` is read only from the environment, in gated tests.
- [x] New dependencies: none. Only the exports in `package.json` changed, and the lockfile is untouched.
- [x] Audit: each successful action writes exactly one C-06 event in the same transaction as the state change. Failures write nothing, and there are rollback tests (`actions.golden.test.ts:437-460`). Review m1 suggests one more rollback case for the lane-bump failure.

## npm audit
5 vulnerabilities (1 low, 4 moderate), all present before this branch and none from it: the dev-only `drizzle-kit → @esbuild-kit → esbuild <=0.24.2` chain (dev-server advisory GHSA-67mh-4wv8-2f99) and `minimatch` 11.0.6–11.0.9 (GHSA-3924-r96c-gp9w, fixable with `npm audit fix`). No high or critical. Track this separately; it doesn't block T-004.

## Cost
- see ledger
