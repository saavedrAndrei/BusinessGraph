# T-010 implementation report (round 1)

- Agent: implementer · Branch: t010-web-signin-shell · Date: 2026-12-07
- Status: done

## Plan

Copied from the ticket's Plan section (written before coding):

- Files: `apps/web/src/api/{client,client.test}.ts`, `apps/web/src/{App,main,SignIn,Shell,session,styles}.*`, `apps/web/{package.json,vite.config.ts}`, `playwright.config.ts`, `tests/e2e/{signin.spec,demo-env}.ts`.
- Typed `fetch` client (`credentials: 'include'`, `X-CG-CSRF: 1` on every non-GET, C-02 envelope → `ApiError`, network failure → `NetworkError`). Minimal client types, no `@cg/core` import.
- TanStack Query `@tanstack/react-query@5.108.6` (exact). No router dependency: two routes via `history.replaceState`, driven by `GET /api/session`.
- Vite dev + preview proxy `/api` → 127.0.0.1:8787 (same-origin cookie). Playwright starts the real API with `CG_LOCAL_DEV=1` and fake values.
- Tests first: `client.test.ts` (vitest) and `tests/e2e/signin.spec.ts` (GC-13 UI, keyboard-only, 375 px).
- Plan review: no (medium risk). Security review follows.

Change during build: a 5xx response without the C-02 envelope (e.g. the Vite proxy's 500 when the API is down) maps to `NetworkError`, so the user sees "Can't reach the server, try again" and not a generic failure. A real C-02 `INTERNAL` from the API stays an `ApiError`.

## Done

- **API client** (`apps/web/src/api/client.ts`): `getSession()` (401 → `null`), `listDemoActors()` (also filters to `kind === 'person'` as a guard), `signIn()`, `signOut()`. Every request uses `credentials: 'include'`. Every non-GET sends `X-CG-CSRF: 1`, sign-in and sign-out included. Errors are parsed into `ApiError { status, code: ErrorCode, message, details }`. Unknown codes become `INTERNAL`. A fetch rejection, or a 5xx without the envelope, becomes `NetworkError`.
- **Session and routing** (`session.ts`, `App.tsx`): the session is a TanStack query on `GET /api/session`. `null` renders sign-in and replaces the URL with `/signin`. An actor renders the shell at `/`. A global `QueryCache.onError` sets the session to `null` on any 401, so later protected reads (T-011) also drop to sign-in. If the session check itself can't reach the server, the app shows "Can't reach the server, try again" with a Try again button.
- **Sign-in page** (`SignIn.tsx`): a labelled "Passcode" password input and a labelled "Sign in as" native `<select>` filled from `GET /api/demo/actors`. Messages:
  - 401 → "Wrong passcode" (the input is kept).
  - 429 → "Too many sign-in attempts. Wait a few minutes, then try again."
  - Network → "Can't reach the server, try again".
  - 404 (demo off) → "Demo sign-in is not available on this server."
  - No person chosen → "Choose a person to sign in as" (checked client-side, no request sent).

  The error is a `role="alert"` paragraph with `tabIndex=-1`, and it receives focus on every failed attempt. Submit is disabled while pending, so it can't be sent twice. The passcode lives only in component state and is cleared on success.
- **Shell** (`Shell.tsx`): a header with "Signed in as <displayName>" and a Sign out button. Sign-out clears cached reads and sets the session to `null`, which routes to `/signin`. A sign-out failure shows an alert. The body is a placeholder until the board arrives (T-011).
- **TanStack Query config** (`main.tsx`): `retry: false`, `refetchOnWindowFocus: false`, 401 → session `null`.
- **Styles**: mobile-first CSS with 44 px controls, a visible `:focus-visible` outline, and AA-contrast colours. The header wraps at 375 px. All text is rendered as React text. No `dangerouslySetInnerHTML`.
- **Vite proxy**: `server.proxy` and `preview.proxy` send `/api` to `http://127.0.0.1:8787`.
- **Playwright**: `webServer` is now an array. It starts the real API (`npx tsx --conditions=@cg/source apps/api/src/main.ts` with `CG_LOCAL_DEV=1`, `DEMO_MODE=true`, and a fake passcode and secret from `tests/e2e/demo-env.ts`) and then the web preview as before.

## Files changed

- `apps/web/package.json`: adds `@tanstack/react-query@5.108.6` and a `test` script (`vitest run`)
- `apps/web/vite.config.ts`: `/api` proxy
- `apps/web/src/api/client.ts`, `apps/web/src/api/client.test.ts` (new)
- `apps/web/src/{App.tsx,main.tsx}` (rewritten), `apps/web/src/{SignIn.tsx,Shell.tsx,session.ts,styles.css,vite-env.d.ts}` (new)
- `playwright.config.ts`: also starts the API
- `tests/e2e/signin.spec.ts`, `tests/e2e/demo-env.ts` (new)
- `package-lock.json`: TanStack Query (the coordinator resolves conflicts)
- `tickets/T-010-web-signin-shell.md` (Plan section), `docs/LEARNINGS.md` (L-020)

## Dependencies added

- `@tanstack/react-query@5.108.6` (exact; pulls in `@tanstack/query-core`). The ticket requires it.
- No router. There are only two routes and both follow the API session, so `history.replaceState` is enough. T-011 can add a router if the board needs deep links per project.

## Interfaces created or changed

- `apps/web/src/api/client.ts`: `createApiClient(fetch?)`, `api`, `ApiError`, `NetworkError`, `Actor`, `ErrorCode`, `ERROR_CODES`. T-011 and T-012 should add their calls here. Writes get the CSRF header automatically.
- `apps/web/src/session.ts`: `SESSION_KEY`, `useSession()`, `useReplacePath()`.
- `tests/e2e/demo-env.ts`: `E2E_DEMO_PASSCODE` and `E2E_SESSION_SECRET` (fake), `API_PORT`. Later e2e tests can sign in with these.

## Deviations from spec

- GC-13 step (3) expects the "Harbor board shown". The board is T-011, so after sign-in the shell shows a placeholder. The e2e checks the session against the API instead: `GET /api/projects` lists Harbor and `GET /api/projects/<Harbor>/board` → 200. T-011 should extend the e2e to assert the board renders.
- GC-13 step (5) is "repeat with the old cookie". The UI e2e checks that the browser's cookie is gone and that protected calls return 401. Replaying the old token is the API part (`apps/api/src/auth/auth.gc13.test.ts`) and is not repeated here.

## Self-verification

| Check | Command | Result |
|---|---|---|
| Web unit tests | `npm test -w apps/web` | 1 file, 12 passed |
| Ticket e2e (1st) | `npm run test:e2e -- signin` | 4 passed (GC-13 UI, keyboard-only, 375 px, plus smoke) |
| verify.sh (1st) | `scripts/verify.sh` | **fail**: typecheck, `document` not found in `tests/e2e/signin.spec.ts` (the root tsconfig has no DOM lib) |
| Lint | `npm run lint` | **fail**: `FormEvent` deprecated; unused `_args`; `String(init.body)` (no-base-to-string). All fixed; no rule disabled |
| verify.sh (final) | `scripts/verify.sh` | `verify: OK`. core 148 passed / 2 skipped, api 98 passed / 1 skipped, mcp 2, web 12; build OK (JS 260.8 kB / 81.3 kB gzip); e2e 4 passed |
| Ticket e2e (final) | `npm run test:e2e -- signin` | 4 passed (4.9 s) |
| Bundle hygiene | Grep `apps/web` for `e2e-fake`, `dangerouslySetInnerHTML`, `localStorage` | no matches |

## Open issues

- **Rate limit and reused servers:** each e2e run makes 2 wrong-passcode attempts from 127.0.0.1. Playwright reuses an API already running on :8787 locally (`reuseExistingServer: !isCI`). Five or more local runs within 10 minutes against the same reused API would return 429. CI always starts a fresh API. A reused dev API with a different `DEMO_PASSCODE` would also fail the e2e.
- `npm run test:e2e -- signin` also runs `smoke.spec.ts`. That is Playwright's filter behaviour, and it is harmless.
- The smoke test's name still says "placeholder page". It passes because the sign-in page keeps the `h1` "Company Graph". It was not renamed, to stay in scope.

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)

- L-020: the e2e used `document` inside `page.evaluate` callbacks, and the root e2e tsconfig has no DOM lib, so typecheck failed. The callbacks became string expressions. Separately, lint flagged `FormEvent` (deprecated in the installed React types) and two test-typing issues. I ran lint only after the full build.

## Cost

- see ledger
