# T-010: Web: sign-in, session and app shell

| Field | Value |
|---|---|
| Story | US-01 |
| Contracts | C-04 (client side) |
| Depends on | T-008 |
| Risk | medium |
| Security-relevant | yes |
| Budget | $5 · max 3 rounds |
| Branch | t010-web-signin-shell |

## Goal
A viewer can enter the passcode, pick a fictional person and land in the app shell showing who they are, and sign out.

## Acceptance criteria
- [ ] Sign-in page: passcode field + person picker (persons only), labelled controls, keyboard-only usable.
- [ ] Wrong passcode → "Wrong passcode", input kept; API down → "Can't reach the server, try again".
- [ ] Shell header "Signed in as <name>" + Sign out; unauthenticated routes redirect to sign-in.
- [ ] Typed API client in `apps/web` sends `X-CG-CSRF: 1` on writes; TanStack Query set up.
- [ ] Usable at 375 px width.

## Golden cases that must pass
- GC-13 (UI part)

## Verify
Exact commands and checks the implementer runs after each meaningful change, and the tester runs at the end:
```bash
scripts/verify.sh
npm run test:e2e -- signin
```

## Out of scope
- Board (T-011)
- Editing (T-012)

## Plan (written by the implementer before coding)
- Files to touch: `apps/web/src/api/{client,client.test}.ts`, `apps/web/src/{App,main,SignIn,Shell,styles}.*`, `apps/web/{package.json,vite.config.ts}`, `playwright.config.ts`, `tests/e2e/signin.spec.ts`.
- Approach: typed `fetch` client (`credentials: 'include'`, `X-CG-CSRF: 1` on every non-GET, C-02 envelope → `ApiError`; network failure → `NetworkError`). Minimal client types (no `@cg/core` import, keeps DB/zod out of the bundle). TanStack Query (`@tanstack/react-query@5.108.6`, exact) with `retry: false` for the session query. No router dependency: two routes (`/signin`, `/`) via `history.replaceState`; the route follows the `GET /api/session` result. Vite `server.proxy` + `preview.proxy` send `/api` to the API on 127.0.0.1:8787, so the cookie is same-origin. Playwright starts the real API (`CG_LOCAL_DEV=1`, fake secret/passcode) next to the web preview.
- Tests to write first: `client.test.ts` (vitest, mocked fetch: CSRF header on POST/DELETE not GET, credentials, envelope parsing, network error); `tests/e2e/signin.spec.ts` (GC-13 UI part, keyboard-only, 375 px).
- Plan review needed: no (medium risk) → security review follows.
