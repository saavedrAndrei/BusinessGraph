# T-002 review report (round 2, CODE mode)

- Agent: reviewer (fresh context: read the ticket, ARCHITECTURE §2/§7/§8, SPEC §5 and C-05, `git diff main...HEAD` without the lockfile apart from spot checks, and the tester report. I read the implementer report only after forming my own view.) · Date: 2026-11-30
- Verdict: **NO BLOCKERS** (0 blockers, 0 major, 7 minor)
- Previous verdict: round 1, PLAN mode: APPROVE with 2 major and 4 minor findings. All 6 are applied (see Checks).

The scaffold matches the plan I approved. Every acceptance criterion maps to code plus a passing check. Scope is tight: no DB, auth, styling or state libraries. The tests check behavior: a real socket for `/api/health`, a real stdio spawn for MCP, and a Playwright check of the rendered heading. All the findings below are optional polish or items for the coordinator.

## Findings
| # | Severity | File:line | Issue | Suggested fix |
|---|---|---|---|---|
| 1 | minor | `src/.gitkeep` | Still tracked. The implementer's `git rm` was denied in headless mode. The file is harmless, but it contradicts the plan ("Remove `src/.gitkeep`") and keeps the stale `src/` convention alive. | **For Andrei:** run `git rm src/.gitkeep` on the branch before merge, or accept it and drop the line from the plan. |
| 2 | minor | `scripts/verify.sh:14` | Plan answer 1 asked for a fixture check of the `.env.example` exception: `.env.example` alone passes, `.env.local` fails. Nobody ran it, neither the implementer nor the tester. By reading the code I confirmed the logic holds under `pipefail`: when the only match is `.env.example`, `grep -v` exits 1, so the `if` is false. If `.env.local` is tracked, it prints and the check fails. Separately, and present before this ticket: if `git ls-files` itself fails, `pipefail` makes the condition false and the check passes silently. | Add a small `tests/scripts/secrets-check.test.sh` with both fixtures in a later ticket, together with wiring `tests/scripts/*.test.sh` into verify (already an open issue). Optionally run `git ls-files >/dev/null` before the check so a git failure aborts under `set -e`. |
| 3 | minor | `packages/core/tsconfig.json:5` | Core gets `"types": ["node"]`. ARCHITECTURE requires core to be framework-free, and core is also bundled into `apps/web`. Node globals and types in core let a later ticket import `node:*` or use `Buffer`/`process` without typecheck catching it, and the failure would only show up in the browser build. | Set `"types": []` in core (the base default). If `vitest.config.ts` needs Node types, give it its own small tsconfig or exclude it. The convention is cheap to set now and costly to retrofit. |
| 4 | minor | `apps/api/src/server.ts:12-28` | `start()` never rejects. If the port is taken (`EADDRINUSE` on 8787 in dev), the promise stays pending and the `'error'` event goes unhandled, so the process crashes with a raw stack trace and not a clear message. | `server.once('error', reject)` inside the Promise (with `reject` added to the executor). |
| 5 | minor | `playwright.config.ts:18` | `reuseExistingServer: !isCI` on the fixed port 4173. With several ticket worktrees open, a local `verify.sh` can quietly reuse another worktree's preview server and test the wrong build. Also, in verify, the web app now builds twice (in the `build` step and again in `webServer`). | Use `reuseExistingServer: false` (`--strictPort` already fails loudly on a clash). Accept the double build as the cost of the standalone `test:e2e` that I asked for in round 1. |
| 6 | minor | `.github/workflows/verify.yml:19,22,31` | The actions are still on `@v4` (Node 20 runtime, which GitHub is retiring). This was accepted in round 1 and is logged as an open issue. | The coordinator bumps `checkout`, `setup-node` and `upload-artifact` to their current majors once confirmed, ideally pinned by SHA. |
| 7 | minor | `tickets/T-002-monorepo-scaffold.md:45` | "reviewed by: ____" is still blank, even though the plan review happened in round 1. | Coordinator fills in "reviewer (round 1, APPROVE)". |

## Focus checks
1. **Plan-review findings: all 6 applied.**
   - Major 1: `verify.sh:19` uses `${GITHUB_HEAD_REF:-…}`, and nothing else in the block changed. CI has `fetch-depth: 0`.
   - Major 2: MCP zero tools works with no private SDK hooks. `server.ts` only passes the public `capabilities: { tools: {} }` constructor option. The helper strictly asserts that the capability is present and `listTools()` returns `[]`. That is stronger than the branch (d) fallback I suggested, and the tester's 7/7 run confirms it in memory and over stdio.
   - Minor 3: `.claude/**` is in the ESLint ignores (`eslint.config.js:16`).
   - Minor 4: absolute `cwd` and `main.ts` path, with a 30 s timeout (`stdio.test.ts:8-12`).
   - Minor 5: `webServer.command` builds core and web first, and `CLAUDE.md` says so.
   - Minor 6: the `src/` doc drift is listed under the implementer's Open issues.
2. **`verify.sh`:** the structure block is unchanged. The secrets block changed only by the `.env.example` filter, and the protected-paths block only by `GITHUB_HEAD_REF`. The new steps are plain commands under `set -euo pipefail`, with no `|| true`, subshells or pipes. The only `|| true` is the existing one inside `bad=$(…)`, which is correct because an empty grep means clean. npm propagates a workspace script's failure, and root `&&` chains short-circuit. The tester confirmed fail-fast with an injected type error (exit 2 at typecheck, no later stage ran).
3. **Conventions:**
   - The `@cg/source` wiring is sound and consistent: `customConditions` in the base, `[]` in each `tsconfig.build.json`, Vitest `ssr.resolve.conditions` spreads `defaultServerConditions`, Vite spreads `defaultClientConditions`, and tsx uses `--conditions`. The `exports` key order (`@cg/source` → `types` → `default`) is right.
   - Tsconfig layering is simple: base → workspace → build. Web overrides to Bundler/JSX/DOM.
   - ESLint uses `strictTypeChecked` with `projectService`, and JS files are exempt from type-aware rules. That is strict but standard, a good default to inherit. Only finding 3 is worth adjusting.
4. **Dependencies:** all exact pins. The only range is `@cg/core: "*"`, which is a workspace link. Each pin is in scope: Hono, `@hono/node-server`, the MCP SDK, React/ReactDOM plus types, the Vite React plugin, and the TS, ESLint, Prettier, Vitest, Playwright and tsx toolchain. There are no DB, auth, styling or state libraries. **Root `vite@8.4.0` (L-008) is justified:** the core, api and mcp Vitest configs import `defaultServerConditions` from `vite` without declaring it, so relying on hoisting would be fragile. The lockfile has one copy (`node_modules/vite` at 8.4.0), inside every peer range (`^8.0.0`, `^6 || ^7 || ^8`).
5. **Security basics:** `.env.example` has exactly the 7 SPEC §5 variables, all clearly fake. `.gitignore` keeps `.env` and `.env.*` and adds only `!.env.example`. The workflow has `permissions: contents: read`, runs only on `pull_request`, and doesn't use `pull_request_target`. No secrets appear in any config file.
6. **`src/.gitkeep`:** still tracked (`git ls-files src`). Logged as minor finding 1 for Andrei.

## Checks
- [x] Matches the ticket's acceptance criteria and contracts. All 7 ACs are met. ARCH §8 order is verified. C-05 holds: the server is named `company-graph`, runs over stdio, and exposes zero tools for now.
- [x] Plan vs. what was built: the differences are explained. The MCP fallback went unused because branch (a) works. The ticket's curl Verify step was replaced by a real-socket test (a human still runs curl).
- [x] No out-of-scope changes. `.gitignore` gains `*.tmp`, `coverage/` and similar entries, which are housekeeping the scaffold needs. `docs/LEARNINGS.md` gains its required entries.
- [x] No weakened or deleted tests. The MCP helper became stricter between rounds.
- [x] Error, empty and permission states: n/a for the scaffold, except the port clash in finding 4.
- [x] No secrets, real names or client data.
- [ ] Not verified by me: the CI workflow on GitHub (not run anywhere yet) and the ticket's curl step. I didn't re-run `verify.sh`, and I rely on the tester's clean run.

## Cost
- see ledger
