# T-012 security report (round 1)

- Agent: security reviewer · Date: 2026-12-07
- Verdict: **PASS** (0 high, 0 medium, 2 low)

Scope: `git diff main...HEAD` on `t012-web-editing` (web write path: `LaneEditor.tsx`, `editing.ts`, `api/client.ts`, `Board.tsx`, `playwright.config.ts`, e2e specs).

## Findings
| # | Severity (high / medium / low) | Area | Issue | Fix |
|---|---|---|---|---|
| 1 | low | Info leakage | `apps/web/src/editing.ts:40`: for 422 and any other non-5xx code that isn't mapped, the UI shows `err.message` from the server. Today the API returns only C-02 messages, so nothing leaks. But the UI trusts the server never to put internal detail there. | Optional: show server text only for `RULE_VIOLATION`, and a fixed string for anything else. |
| 2 | low | E2E hygiene | `playwright.config.ts:45`: the **web** dev server still has `reuseExistingServer: !isCI` (from T-010, unchanged here). The API server is `reuseExistingServer: false` (line 37), so writes always go to a fresh in-memory API. The only risk is that a stale local web build gets reused. | None needed for T-012. If it causes confusing results, set the web server to `false` as well. |

## Threats checked
- **CSRF:** all four writes (`createItem`, `renameItem`, `moveItem`, `deleteItem`) go through `action()` → `request('POST', …)`, which always sets `X-CG-CSRF: 1` and uses `credentials: 'include'` (`client.ts:125-143`, `:178-201`). Both forms (`LaneEditor.tsx:129`, `:280`) use `preventDefault()` and have no `action=` attribute. No `sendBeacon`, and no write uses GET.
- **Authorization:** the controls depend on `own = lane.actorId === session.id` (`Board.tsx:131`), which is only for display. The request bodies send only `laneId` (from server board data), `phaseId` (only accepted if it matches `board.phases`, `LaneEditor.tsx:104`), `itemId`, `version`, `title` and `stage`. The client never sends an owner or actor id, so the server takes the actor from the session. If someone crafts a `laneId` or `itemId`, the server still enforces GC-05 and T-008 (already accepted). Spoofing the UI gives no extra power.
- **XSS:** every title is rendered as a JSX text node or attribute: item title, rename input `value`, `aria-label={`Rename ${item.title}`}` and the other labels, the confirm dialog (a custom `aria-labelledby` element, not `window.confirm`), and error text in `LaneAlert`. The diff has no `innerHTML`, `dangerouslySetInnerHTML` or `window.confirm`.
- **Input:** the client's `validateTitle` (trimmed, 1–200) matches the core rule (`actions.rules.test.ts:17-26`). The client sends `title.trim()`. The server is still the authority, and server title errors map through `isTitleError`.
- **Information leakage:** 5xx and network errors show a generic "Couldn't save". 401, 403, 404 and 409 use fixed strings. `toError` replaces non-envelope bodies with generic text (`client.ts:111-122`). See L1.
- **E2E data:** the API is fresh per run (`reuseExistingServer: false`, in-memory PGlite) and uses fake `E2E_*` values from `tests/e2e/demo-env.ts`. Editing specs run in a separate Playwright project that depends on the read-only project, so writes don't contaminate read tests.
- **Dependencies:** no `package.json` or lockfile changes. `npm audit --audit-level=high` reports 0 high/critical. The 4 moderate and 1 low findings are pre-existing dev-tooling issues (esbuild via drizzle-kit, minimatch), not added by this ticket.
- **Constitution:** no per-person metrics, scores or rankings were added. Writes go through C-02 actions, which log events on the server.

## Checklist
- [x] Permissions enforced on the server, not only in the UI
- [x] Individuals protected: team-level by default, individual by consent (VISION §5)
- [x] Input validation and injection (SQL, prompt injection from user content): no new server code. Titles are rendered as text only.
- [x] Secrets: none in code, logs or client bundle (e2e uses fake demo values)
- [x] New dependencies reviewed (name, maintainer, need): none added
- [x] Audit: consequential actions are logged (server-side C-02 action path, unchanged)

## Cost
- see ledger
