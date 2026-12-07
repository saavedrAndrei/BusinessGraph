# T-007 security report (round 1)

- Agent: security reviewer · Date: 2026-12-07
- Verdict: **PASS** (0 high, 0 medium, 4 low)
- Scope: `git diff main...HEAD` on `t007-read-queries`: `queries/queries.ts`, `queries/shapes.ts`, `queries/freshness.ts`, `policy/read-policy.ts`, `actions/done-at.ts`, `packages/core/package.json` exports. Threat model: cross-project probing (D-016), agent scope (D-008, GC-10), injected titles (GC-12), surveillance (VISION §5).

## Findings
| # | Severity | Area | Issue (file:line, abuse) | Fix |
|---|---|---|---|---|
| 1 | low | Existence leak (timing) | `queries.ts:163-167`, `269-293`. Missing and hidden objects return the same code and message, but they take different numbers of DB round trips. A missing project costs 1 query. A hidden project in the same org costs 2 (`isProjectMember`). A hidden live item costs item, lane and membership lookups, while a random id costs item and event lookups. The gap is about one indexed query, so it is not practical to exploit over HTTP from a signed-in demo user who uses unguessable UUIDv7 ids. | No change needed now. If ids ever become guessable or enumerable, make the paths take the same number of queries, for example with a single join that includes membership. T-008's rate limiting covers the rest. |
| 2 | low | Visibility consistency (review finding 2) | `queries.ts:287-293` vs `227-238`. Item history is authorized at project level. `getLane`/`getBoard` also require the lane owner to still be a member. A current project member can read the history of items in a former member's lane, even though that lane returns `NOT_FOUND`. Nothing crosses a project or org boundary, and the reader is entitled to the project (SPEC §5), so this is **not a leak**, only a rule mismatch. | Decide on one rule and write it down (DECISIONS or the impl report). Project-scoped history is acceptable. |
| 3 | low | Policy drift (review finding 3) | `queries.ts:139-144` duplicates the member + org check that `read-policy.ts:47-54` implements. The two agree today. If they drift, a future policy change (for example, org suspension) could reach board/lane/history but not the project list, or the other way round. Review finding 1 (a member without a lane is missing from the board) only under-shows data. It is **not a security issue**. | Move `visibleProjectIds(db, reader)` into `read-policy.ts` and use it in `listProjects`. |
| 4 | low | Deleted-item authorization | `queries.ts:272-284` reads the create event with no `org_id` filter, then authorizes through `payload.after.laneId`. This is safe today: item ids are server-generated (`uuidv7()` in `run-action.ts:198`), events are written only by actions, agents cannot write, and the later event read is filtered by the lane's org (`:302`). It would become unsafe if any future path let a client choose item ids or write raw events (an attacker could plant a create event that points to their own lane and read another item's history). | Add a code comment and a test that pins the invariant "item ids are server-generated and the event log is written only by actions". Optionally filter the create-event lookup by `reader.orgId`. |

## Specific checks
- **Every read goes through policy.** `listProjects` uses inner join on membership + `project.orgId = reader.orgId`. `getBoard` uses `canReadProject` (org check, then `isProjectMember`) before any phase/lane/item read. `getLane` uses `canReadProject` on the lane's `projectId`/`orgId`. `getItemHistory` resolves live item → lane, or deleted item → create event's `laneId` → lane, runs `canReadProject`, then reads events filtered by `orgId`. No path returns data from a project the reader (or the agent's owner) is not a member of. ✔
- **D-016.** Malformed, missing and hidden ids all return `{code:'NOT_FOUND', message:'Not found'}`. There are no `details` and no echoed ids or names. An unknown caller also gets `NOT_FOUND`, and `listProjects` returns `[]`. ✔
- **Unknown `phaseId`.** Validation (UUID shape) runs before auth and does not depend on whether the project exists. A well-formed id from a hidden project, or a random one, filters items only inside the already-authorized project's lanes, so both give "all lanes, no items". They cannot be told apart. ✔
- **Agents.** `resolveReader` re-reads `kind`/`orgId`/`ownerActorId` from the DB and ignores what the caller object claims. An agent with no owner, an owner in another org, or an owner who is not a person resolves to `null`, which means nothing is visible. Token revocation (`revoked_at`) belongs to the auth layer (T-008), so T-008 must keep rejecting revoked tokens before a query is called. The queries are read-only, so no agent write path exists here. ✔
- **SQL injection.** Everything goes through Drizzle. The raw `sql` fragments in `done-at.ts` and `queries.ts:273` interpolate only column objects and constant literals. `inArray` and `eq` bind parameters. No user input is concatenated into strings. ✔
- **Prompt injection (GC-12).** Titles are returned only as values in typed fields (`Item.title`, event `payload`). The core layer interprets no content. The MCP wrapping is T-009's job. ✔
- **Privacy (VISION §5).** `shapes.ts` uses `z.strictObject` everywhere, so no counts, scores, rankings or activity metrics per person exist and none can be added silently. The board sorts by display name, not by activity. Freshness is per lane and SPEC-defined, not a ranking. ✔
- **Errors.** Unexpected errors become `INTERNAL`/`Internal error`. The raw error goes only to the injected `onInternalError`, and T-008 must not log payloads or titles at a verbose level there. ✔
- **Secrets / dependencies.** No secrets in the diff. No new dependencies: `package.json` changes only `exports`, and the lockfile is unchanged. `npm audit`: 5 existing issues (1 low, 4 moderate: esbuild via `drizzle-kit`'s `@esbuild-kit`, minimatch), all dev tooling, none from this branch, and no high or critical.

## Checklist
- [x] Permissions enforced on the server, not only in the UI (core read policy, checked on every query)
- [x] Individuals protected: team-level by default, individual by consent (VISION §5). Strict shapes, no per-person aggregates.
- [x] Input validation and injection (UUID validation, parameterized SQL, titles treated as data)
- [x] Secrets: none in code, logs or client bundle
- [x] New dependencies reviewed: none added
- [x] Audit: reads only; the event log is read without changes (append-only kept)

## Cost
- see ledger
