# T-010 test report (round 1)

- Agent: tester · Branch tested: t010-web-signin-shell · Commit: see git log · Date: 2026-12-07
- Verdict: PASS

## Acceptance criteria
| Criterion | Result | Evidence |
|---|---|---|
| 1. Sign-in page: passcode + person picker (persons only), labelled, keyboard-only | PASS | `signin.spec.ts` GC-13 test (no "Status Agent" option; `getByLabel` finds both controls); keyboard test: Tab order, Enter submit, Shift+Tab, sign out by Enter. Source: native `<label htmlFor>`; client also filters `kind==='person'`. |
| 2. Wrong passcode → "Wrong passcode", input kept; API down → "Can't reach the server, try again" | PASS | `signin.spec.ts` (wrong passcode, value kept, focus on alert). Added `signin-errors.spec.ts`: `route.abort` on POST → message + input kept; 502 non-envelope → same message; picker fetch down → message + "Try again" recovers; 429 → "Too many sign-in attempts…" + input kept. |
| 3. Header "Signed in as <name>" + Sign out; unauthenticated routes redirect | PASS | GC-13 test: `/` → `/signin` when anonymous; shell shows name; sign out → `/signin`, cookie gone, API 401. Added: cleared cookies + reload → redirect, shell gone. |
| 4. Typed client sends `X-CG-CSRF: 1` on writes; TanStack Query set up | PASS | Added browser-level test: every POST/DELETE to `/api/` has `x-cg-csrf: 1`. `client.test.ts` (12 tests) covers header on writes only and `credentials: 'include'`. TanStack Query used in SignIn/session (code read). |
| 5. Usable at 375 px | PASS | 375 px test: submit and sign-out in viewport, scrollWidth − clientWidth ≤ 0. |

Extra probes: passcode never in URL, request URLs, localStorage or sessionStorage (new test + original). Grep of `apps/web/src`: no `dangerouslySetInnerHTML`, no `localStorage`/`sessionStorage` use.

## Golden cases
| Case | Result | Evidence |
|---|---|---|
| GC-13 (UI part) | PASS | `signin.spec.ts` GC-13 test passes. |

Deviation judgement: GC-13 step 3 checks the board API (200 for the Harbor board) rather than the board UI. Acceptable: the board UI is T-011 and out of scope. The follow-up board-UI check belongs to T-011.

## Regression
- `scripts/verify.sh` → `verify: OK` (typecheck, lint, tests: core 148, api 98, mcp 2, web 12; build; e2e 4/4).
- `npm run test:e2e -- signin` ×2 → 10/10 each time, no 429 from API reuse.
- Tests added: 6 in `tests/e2e/signin-errors.spec.ts` (eslint and prettier clean).

## Failures for the implementer
None.

## Notes
- The 429 and API-down cases are simulated with `page.route`, so they prove the UI mapping, not the API's real rate limit (covered in the API tests).

## Cost
- see ledger
