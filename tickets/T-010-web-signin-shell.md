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
- Files to touch:
- Approach:
- Tests to write first:
- Plan review needed: yes / no → reviewed by: ____
