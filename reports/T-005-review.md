# T-005 review report (round 1, PLAN mode)

- Agent: reviewer (fresh context: read only the ticket Plan, `reports/T-005-impl.md` §Plan, SPEC C-02/C-04/§5/§6, DECISIONS D-008/9/10/14, ARCHITECTURE §6, `schema.ts`, current `apps/api/src`, T-004/6/8/9 tickets) · Date: 2026-12-06
- Verdict: **APPROVE** (0 blockers, 0 major, 7 minor suggestions). No design problem that would be costly to undo.

## Threat-model summary
I judged the plan against three attackers: a curious user, a stolen cookie and a spoofed header.
- **Curious user.** Default deny on `/api/*` with an exact allowlist. Identical `401` for a wrong passcode, an unknown actor and an agent actor. Passcode compared as `timingSafeEqual` over two 32-byte SHA-256 digests, so neither length nor prefix leaks. Malformed bodies count as failures. Agents never appear in `/api/demo/actors`. Bearer takes precedence over the cookie and never falls back to it. Holds up.
- **Stolen cookie.** The HMAC-SHA256 signature is verified with `crypto.subtle.verify`. `exp` sits inside the signed payload and is checked against the injected clock, so a client can't extend the session by editing `Max-Age`. Every request re-checks that the actor exists and has `kind = person`. The cookie is httpOnly + SameSite=Lax. Residual risk: a copied cookie stays valid until `exp` (≤ 12 h). That's accepted for R1 (Q1).
- **Spoofed header.** `X-Forwarded-For` is never read. `x-real-ip` is trusted only when `VERCEL=1`, where Vercel's edge overwrites it. Anywhere else the socket address is used. CSRF uses a custom header, which forces a CORS preflight, and SameSite=Lax adds a second layer. A Bearer request can't be forged cross-site without a preflight. Holds up.
- **Tokens.** 256-bit `randomBytes` in base64url, regex pre-check, SHA-256 hex lookup, plaintext only in the return value. The DB check constraint already limits stored scopes to `read`, and the plan requires `actor.kind = agent`. Revoked → `401`. Good.
- **Config.** Fails closed: no default secret, `SESSION_SECRET` ≥ 32 chars, `DEMO_PASSCODE` required when demo mode is on, and errors name variables but never their values. Good.

## Answers to the implementer's questions
1. **Accept.** Data is fictional (D-009) and anyone with the passcode can already become any actor, so revocation adds no real protection in R1. Rotating `SESSION_SECRET` is the emergency "revoke all" lever; write that down in the README/ops note. Server-side revocation belongs with the OIDC replacement, not a new R1 ticket.
2. **Accept.** The passcode only unlocks fictional data, and a durable limiter would need a schema change for no demo value. Record the 10 × instances caveat in the code comment and in Deviations.
3. **Yes.** Use `RATE_LIMITED` / `429`, listed under Deviations so the coordinator can fold it into the C-02 table. It never reaches MCP, because Bearer requests aren't passcode-limited.
4. **Yes.** It blocks login-CSRF (being signed in as an attacker-chosen actor) and logout-CSRF for the cost of one header in T-010. Bearer stays exempt. This is stricter than C-04 and still consistent with its intent.
5. **Yes.** With the flag off, a deployment has no passcode surface at all, which matches T-006 (`demo:reset` also requires `DEMO_MODE=true`). The deploy checklist must set `DEMO_MODE=true` on Vercel.
6. **Consistent.** C-04 says nothing about the shape. T-004 checks `actor.kind === 'agent'` on the C-01 `Actor`, which `identity.actor` carries unchanged. T-008 gets two independent layers: a scope check at the route and the actor-kind check in policy, which is defence in depth for GC-09. The `'session'|'token'` literal type makes a mistaken `identity.kind === 'agent'` a TypeScript error. See minor finding 1 for the logging field.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | `reports/T-005-impl.md:50-54` (`RequestIdentity.kind`) | The NFR log field `actorKind` must come from `identity.actor.kind`. `identity.kind` is a different thing, and T-008 could confuse the two. | Add a TSDoc on `kind` ("credential kind, NOT actor kind; log `actor.kind` as actorKind"), or rename it `credential`. Either is cheap now. |
| 2 | minor | `reports/T-005-impl.md:81` (`secureCookies`) | `Secure` depends only on `NODE_ENV === 'production'`. A Vercel preview or a future container (D-010) without that variable would send the cookie without `Secure`. | Use `secureCookies = NODE_ENV === 'production' \|\| VERCEL === '1'`, and add a config test for each case. |
| 3 | minor | `reports/T-005-impl.md:107` (`'unknown'` bucket) | If `VERCEL=1` but `x-real-ip` is missing, every client shares one bucket, so 10 bad attempts lock out everyone (cheap DoS). | On Vercel, treat a missing `x-real-ip` as an anomaly: log it, keep the `'unknown'` bucket (still fails safe), and cover the case with a test. Also normalise IPv6-mapped IPv4 (`::ffff:`) for socket addresses. |
| 4 | minor | `reports/T-005-impl.md:141` (public allowlist) | The allowlist is only safe if it matches method plus exact path. A prefix match (`startsWith('/api/demo')`, `/api/session*`) would open routes T-008 adds later. | Implement it as a `Set` of `"METHOD /path"` strings. Add tests that `/api/session/x`, `/api/demo/actors/extra` and `PUT /api/session` all get `401`. |
| 5 | minor | `reports/T-005-impl.md:131` (logging `reason`) | T-008 owns the single structured request log line. A separate auth logger here would produce a second line, or one that T-008 has to undo. | Put `reason` on the context (`c.set('authFailure', reason)`) and have T-008's logger emit it. Log nothing in T-005 except through that path. The logging test still applies. |
| 6 | minor | `.env.example:6` · `config.ts` (planned) | The example `SESSION_SECRET` is at least 32 characters, so a copied `.env.example` passes validation with a publicly known secret. | Reject a `SESSION_SECRET` that equals the `.env.example` placeholder (or contains `fake-`) when `NODE_ENV=production` or `VERCEL=1`, and test it. |
| 7 | minor | `reports/T-005-impl.md:75-79` (session checks) | `iat` isn't validated, so a forged payload is impossible but a clock-skewed one is accepted. Not exploitable without the secret. | Optionally check `iat <= now + 60s` and `exp - iat === 43200`. That's cheap, and it rejects payloads written by a future format by mistake. |

## AC → test mapping (plan)
| AC | Planned test | OK |
|---|---|---|
| AC1 AuthProvider in core, demo impl in api | types in `@cg/core/auth`, `demo-provider.ts`; exercised by middleware tests | yes |
| AC2 C-04 routes, flags, 12 h, constant time | `auth.session`, `auth.passcode`, `auth.demo-actors` | yes |
| AC3 rate limit 10/IP/10 min → 429 | `auth.rate-limit` (incl. IP source and spoofing) | yes |
| AC4 tokens hashed, never stored or logged, revoked → 401, scopes | core `auth.tokens`, `auth.middleware`, `auth.logging` | yes |
| AC5 middleware `{actor,kind,scopes}` / 401; CSRF | `auth.middleware` | yes |
| AC6 creation function returns plaintext once | core `auth.tokens` (printing is T-006's job, which is a reasonable split) | yes |
| GC-13 API part | `auth.gc13` | yes |

## Checks
- [x] Meets the ticket's acceptance criteria and contracts (C-02 error shape, C-04 routes, flags and limits)
- [x] Fits ARCHITECTURE: core stays framework-free (`Headers` in, Zod `Actor` out, no Hono in core), policy stays on the server, actions untouched
- [x] Stays in scope: no `schema.ts`/`drizzle/`/`actions/`/`policy/` changes, no action or read routes, no UI, no new dependencies. Changes to `app.ts`/`server.ts`/`main.ts` are limited to `createApp(deps)` wiring and are justified.
- [x] Names its tests; tests come first
- [x] No weakened tests (existing `app.test.ts`/`server.test.ts` assertions stay the same)
- [x] Error, empty, denied and conflict states are covered: 400/401/403/404/429, missing config
- [x] No secrets, real names or client data (fictional Meridian Labs fixture; config built in code, `.env` never read)
- [ ] Not checked: the installed Hono API behaviour the implementer cites (`getSignedCookie` returning `false` vs `undefined`, `hono/vercel` reading only `x-real-ip`). The tester/code review should confirm both with tests, which the plan already includes.

## Cost
- see ledger
