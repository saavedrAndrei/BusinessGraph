# T-011 security report (round 1)

- Agent: security reviewer · Date: 2026-12-07
- Verdict: **PASS** (0 high, 0 medium, 2 low)
- Scope: `git diff main...HEAD` on `t011-web-board` (web board, project picker, API client, e2e specs).

## Findings
| # | Severity (high / medium / low) | Area | Issue | Fix |
|---|---|---|---|---|
| 1 | low | Route param robustness | `apps/web/src/Projects.tsx:11-14` `projectIdFromPath` calls `decodeURIComponent` on the URL segment without a try/catch. A malformed deep link such as `/projects/%E0%A4%A` throws `URIError` during render. That blanks the shell for whoever opens the link. It is self-inflicted only: there is no data exposure and no effect on other users. | Wrap it in try/catch and return `null`, which falls back to home. Optionally add a UUID shape check before calling the API. |
| 2 | low | Hardening (defence in depth) | `client.ts` `getBoard` re-encodes the id with `encodeURIComponent`, which leaves `.` unescaped. A decoded id of `..` would give `/api/projects/../board`. Today this can't be reached, because the browser normalizes `.`/`..` and `%2e%2e` segments in `location.pathname` before the regex sees them. Even if it were reachable, the request would be a same-origin GET with the caller's own session, so the server policy still applies. | Validate the id against the server's id format (UUID) in `projectIdFromPath`. This also closes finding 1. |

## Threat checks (brief)
- **XSS:** No `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, markdown or `href` in `apps/web/src` (grep). Titles, actor names, project names and phase names render only as React text children (`Board.tsx` item-title, lane `h2`, filter labels; `Projects.tsx` buttons). Two e2e probes create titles containing `<b>`, `<i>` and `<img onerror>` through real actions and assert literal text, zero injected elements, and escaped `innerHTML` (`board.spec.ts:186-227`, `board-tester.spec.ts:104-161`).
- **Route parameters:** The id is taken from `/projects/([^/]+)`, decoded, and then re-encoded with `encodeURIComponent` in `client.ts` `getBoard`, so `/`, `?` and `#` can't escape into other API routes. Navigation also encodes (`Projects.tsx` `go(/projects/${encodeURIComponent(id)})`). Authorization stays on the server (C-03 membership → 404). See low findings 1 and 2.
- **Information leakage:** Any 404 renders the same "Project not found / It doesn't exist or you aren't a member" text for unknown and hidden projects (D-016). The error banners show only fixed strings ("Can't reach the server." / "Couldn't load the board."). No status codes, messages or stack traces from the API are shown.
- **E2E test data:** Probes are created through `item.create` and removed in `finally` through `item.delete`, with the status asserted. The tester spec also checks that the board no longer contains the probe. `playwright.config.ts` starts the API with `CG_LOCAL_DEV=1` (in-memory PGlite) and `reuseExistingServer: false` (L-022), so the tests can't write to a non-local or persistent API. The append-only event rows from create/delete stay only in the ephemeral DB, which is expected. The web dev server has `reuseExistingServer: !isCI`, but it only serves the bundle. The API under test is always the fresh local one.
- **CSRF / auth:** This change adds no new write paths in the app. Reads use the existing cookie client. Test writes send the CSRF header.
- **Dependencies:** `package.json` and the lockfile are unchanged, so there are no new packages. `npm audit` reports 1 low and 4 moderate findings. All are pre-existing dev tooling (`drizzle-kit` → `esbuild` dev-server advisory, `minimatch`). None is high or critical, and none comes from this diff.
- **Privacy / constitution:** The board shows lanes and items per actor as C-03 specifies. It adds no metrics, scores, rankings or per-person aggregates. "Stale" is a lane freshness flag defined in the spec, not a score of the person.

## Checklist
- [x] Permissions enforced on the server, not only in the UI. The UI only maps the server's 404 and adds no client-side gating.
- [x] Individuals protected: team-level by default, individual by consent (VISION §5). No new per-person metrics.
- [x] Input validation and injection. User text is rendered as text, and the route id is encoded before it reaches the API. SQL and MCP are not touched.
- [x] Secrets: none in code, logs or the client bundle. The e2e passcode is the existing local test constant.
- [x] New dependencies reviewed. There are none.
- [x] Audit: consequential actions are logged. No new actions. The e2e probes go through the real audited action path.

## Cost
- see ledger
