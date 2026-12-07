# T-010 security report (round 1)

- Agent: security reviewer · Date: 2026-12-07
- Scope: `git diff main...HEAD` on `t010-web-signin-shell` (web sign-in, shell, API client, Vite proxy, e2e wiring). Server side unchanged; T-005/T-008 accepted controls assumed.
- Verdict: **PASS** (0 high, 0 medium, 3 low)

## Findings
| # | Severity (high / medium / low) | Area | Issue | Fix |
|---|---|---|---|---|
| 1 | low | Test harness | `playwright.config.ts:26` `reuseExistingServer: !isCI` on the API webServer: locally, e2e will reuse whatever already listens on 8787, which could be a dev API on a real `DATABASE_URL` rather than the throwaway PGlite one. Tests would then sign in/out against it (they fail on the fake passcode, so no write today, but later e2e tickets may write). | Use a dedicated e2e API port, or set `reuseExistingServer: false` for the API entry. |
| 2 | low | Dependencies | `npm audit`: 5 dev-only issues (4 moderate, 1 low): esbuild ≤0.24.2 via `drizzle-kit` → `@esbuild-kit/*`, and `minimatch` 11.0.6–11.0.9. Neither is introduced by this branch (lockfile diff adds only `@tanstack/react-query`/`query-core` 5.108.6). `npm audit --omit=dev`: 0 vulnerabilities. | Track separately; `npm audit fix` for minimatch in a chore ticket. |
| 3 | low | Deployment | Vite `server`/`preview` proxy forwards `/api` to `127.0.0.1:8787` (`apps/web/vite.config.ts:6`). Fine locally (preview bound to `127.0.0.1`), but the same-origin assumption that keeps `cg_session` first-party and CSRF simple must hold in production too. | Deploy ticket: serve web and `/api` from one origin; do not add permissive CORS to make a split-origin deploy work. |

## Threat checks (brief)
- **Passcode:** held only in `SignIn` component state (`SignIn.tsx:31`), cleared on success; sent only in the POST JSON body. No `localStorage`/`sessionStorage`/`console`/URL/query-key use (grep over `apps/web`). Query keys are `['session']` and `['demo-actors']` only. Input is `type="password"`, `autoComplete="off"` (sensible for a shared demo passcode). Error text is fixed client strings, never the server message or the passcode.
- **CSRF:** `client.ts:74` adds `X-CG-CSRF: 1` to every non-GET (POST and DELETE `/api/session`), matching SPEC C-04 l.209. GETs (`/api/session`, `/api/demo/actors`) are read-only.
- **XSS:** no `dangerouslySetInnerHTML`/`innerHTML`; `displayName` rendered as JSX text (`Shell.tsx:20`, `SignIn.tsx` options). No URLs built from data.
- **Open redirect:** none. `useReplacePath` only ever writes the constants `/signin` or `/` via `history.replaceState`; no `next`/return parameter.
- **Session:** authenticated state comes only from `GET /api/session` (`session.ts`); 401 → `null`. Any query 401 drops to sign-in (`main.tsx`). Sign-out clears cache only after the server confirms; on failure the user stays signed in with an error, which is correct. Client sees `Actor` only, no token or cookie access (HttpOnly from T-005).
- **Bundle:** no `import.meta.env`, no `define`, no `envPrefix` change; client avoids `@cg/core` (comment `client.ts:2`, grep confirms no `@cg/` imports in `src`). E2E values in `tests/e2e/demo-env.ts` are labelled fakes for an in-memory demo and are not imported by the web app.
- **Dependencies:** `@tanstack/react-query` 5.108.6 (+`query-core`), MIT, TanStack (well-maintained), pinned exactly, with lockfile integrity hashes. Need is justified (server-state cache + 401 handling).
- **Dev server / CORS:** proxy only, no `cors` config, no `changeOrigin`; API accepts nothing new. API code is untouched by this diff.
- **Errors:** UI shows fixed messages; `toError` never surfaces stack traces.

## Checklist
- [x] Permissions enforced on the server, not only in the UI (client holds no auth decisions; server unchanged)
- [x] Individuals protected: team-level by default, individual by consent (VISION §5): no metrics, scores or rankings added
- [x] Input validation and injection (SQL, prompt injection from user content): no SQL/MCP surface in diff; text rendered as text
- [x] Secrets: none in code, logs or client bundle
- [x] New dependencies reviewed (name, maintainer, need)
- [x] Audit: consequential actions are logged (no new server actions; sign-in/out logging is T-005's)

## Cost
- Model: claude-opus-5-5 · Tokens in/out: see ledger · Cost: see ledger
