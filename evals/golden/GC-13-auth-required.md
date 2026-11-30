# GC-13: Sign-in is required
- Proves: US-01
- Setup: C-07 seed; fresh browser with no session; `DEMO_PASSCODE` set
- Steps: (1) `GET /api/projects/<Harbor id>/board` with no session; (2) sign in with a wrong passcode as Ana Ríos; (3) sign in with the correct passcode as Ana Ríos; (4) sign out; (5) repeat step 1 with the old cookie
- Expected: (1) `401 UNAUTHENTICATED`; (2) "Wrong passcode" shown, no `cg_session` cookie set; (3) Harbor board shown, header "Signed in as Ana Ríos"; (4) cookie cleared; (5) `401`
- How to run: `npm run test:golden -- GC-13` (Playwright + API-level)
