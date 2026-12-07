# T-010 review report (round 1)

- Agent: reviewer (fresh context: read only the ticket, spec sections and the diff) · Mode: code · Date: 2026-12-07
- Verdict: NO BLOCKERS (APPROVE)
- Scope of this review: correctness, the API contract, accessibility and test quality. The security-reviewer runs in parallel.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | major | `playwright.config.ts:25` + `tests/e2e/signin.spec.ts:31,88` | Rate-limit reuse risk. Locally `reuseExistingServer: true` reuses the in-memory API. Each full run makes 2 real wrong-passcode POSTs from 127.0.0.1. The limiter allows 10 failures per 10 min, so the 6th run inside 10 min (5th if someone also signs in wrong by hand) gets 429 and the GC-13 test fails with a confusing "Too many sign-in attempts" alert. CI is safe (fresh server). | Either run the e2e API on its own port and never reuse it (`reuseExistingServer: false` for the API entry only), or add a line to the test report and LEARNINGS saying that a red GC-13 with a 429 locally means "restart the API". The first option is preferred because it is deterministic. |
| 2 | minor | `apps/web/src/App.tsx:15-24` | Any non-401 session error (a real `500 INTERNAL` envelope, `429`) shows "Can't reach the server, try again", but the server *was* reached. | Show the unreachable message only for `NetworkError`. Otherwise show a generic "Something went wrong, try again". |
| 3 | minor | `apps/web/src/SignIn.tsx:38-41` | If `POST /api/session` returns 204 but the next `GET /api/session` still returns 401 (for example, a Secure cookie on plain http), the user stays on the sign-in form with no message and the passcode cleared. | After `invalidateQueries`, read `SESSION_KEY`. If it is still `null`, set an error such as `MESSAGES.failed`. |
| 4 | minor | `apps/web/src/Shell.tsx:9-13` | Sign-out removes cached queries but does not cancel in-flight ones. A late response could put data back into the cache. There are no other queries today, so this only matters once T-011 adds the board. | Call `queryClient.cancelQueries()` before `removeQueries`, or use `queryClient.clear()` and then `setQueryData(SESSION_KEY, null)`. |
| 5 | minor | `apps/web/src/SignIn.tsx:71-79` | When the picker fails to load, the alert gets no focus, unlike sign-in errors. `role="alert"` still announces it, so this is a consistency issue. | Optional: focus the "Try again" button or the alert. |
| 6 | minor | `apps/web/src/SignIn.tsx:81` | `aria-describedby` sits on the `<form>`, where most screen readers ignore it. It does no harm. | Put it on the passcode input instead, or drop it, since focus plus `role="alert"` already covers this. |

## Brief checklist
- **API client vs C-04/C-02.** Paths are `/api/session` (GET/POST/DELETE) and `/api/demo/actors`, matching `apps/api/src/auth/routes.ts`. Every request uses `credentials: 'include'`. `X-CG-CSRF: 1` goes on every non-GET (`client.ts:75`) and is tested at unit level and in the browser (`signin-errors.spec.ts:67`). Envelope parsing reads `{ ok:false, error:{code,message,details} }`. An unknown code maps to `INTERNAL`. Typed errors cover 401 (session → `null`; sign-in → "Wrong passcode"), 429, a network rejection, a 5xx without an envelope (→ `NetworkError`) and an unknown code. ✔
- **Session is server-driven.** `useSession` always calls `GET /api/session`. While it is pending, only "Checking your session…" shows, so no protected content flashes. `getSession` handles 401 itself, so the global QueryCache 401 handler cannot loop. Each `useReplacePath` only replaces the URL when it differs, so redirects cannot loop. Sign-out removes every non-session query and sets the session to `null` (see #4). ✔
- **Accessibility.** Native `<label htmlFor>` on both controls. On each failed attempt, focus moves to the error (`key={attempt}` remount plus effect). The e2e test covers a keyboard-only flow. The 375 px test checks there is no horizontal overflow and that the controls are in the viewport. ✔
- **GC-13 step 3 deviation.** Checking `GET /api/projects/<harbor>/board` returns 200 instead of rendering the board is acceptable: the board UI is out of scope (T-011). **T-011 must add the "board shown" UI assertion to GC-13.** ✔ with follow-up.
- **Dependencies.** `@tanstack/react-query` is pinned exactly at `5.108.6`. Not adding a router is justified for two routes. `apps/web/src` has no `@cg/*` imports, so no DB or zod code reaches the bundle. ✔
- **Tests.** No assertions weakened. `smoke.spec.ts` is unchanged and still passes (the sign-in page has the same h1). The e2e tests run against the real API seeded with C-07 via Playwright `webServer`. Failure cases (API down, 502, 429) use `page.route` and are labelled as such in the test report. Rate-limit reuse risk: #1.
- **Scope.** The changes stay within `apps/web`, `tests/e2e`, `playwright.config.ts`, the ticket plan section, reports, and LEARNINGS L-020. No out-of-scope changes.

## Checks
- [x] Matches the ticket's acceptance criteria and contracts (AC 1–5, C-04 client side, C-02 envelope)
- [x] Plan vs. what was built: matches the plan; the tester added `signin-errors.spec.ts` and `demo-env.ts`
- [x] No out-of-scope changes
- [x] No weakened or deleted tests
- [x] Error, empty and permission states handled (minor gaps #2, #3)
- [x] No secrets, real names or client data (e2e values are labelled fakes; the names are fictional C-07 names)
- Not run by me: `scripts/verify.sh`. I relied on the tester's report (`verify: OK`, e2e green ×2) and did not re-run it, to stay within budget.

## Cost
- see ledger
