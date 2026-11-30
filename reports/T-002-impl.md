# T-002 implementation report (round 2, BUILD)

- Agent: implementer · Branch: t002-monorepo-scaffold · Date: 2026-11-30
- Status: **done**. `npm ci && scripts/verify.sh` passes from clean, with all 8 steps: structure, secrets, protected paths, typecheck, lint, test, build and e2e. The lockfile and `.env.example` are committed. One leftover item: `git rm src/.gitkeep` was denied in this run, so `src/.gitkeep` is still tracked (see Open issues).

## Round 2 changes (feedback from round 1)
1. Ran `npm install`, which created `package-lock.json` (242 packages), and committed it. Every version in all four workspace `package.json` files is exact (a grep for `"^` or `"~` found nothing).
2. Ran `npx playwright install chromium`, which installed Chrome Headless Shell 159.0.8154.6.
3. Created `.env.example` with fake values only (§9). It is staged and tracked, and the secrets check passes with it tracked. `.env` stays ignored by the first `.gitignore` rule. No `.env` file exists in the worktree.
4. Ran `git rm src/.gitkeep`. **Denied** ("Permission to use Bash has been denied… don't ask mode"). The file is still tracked and is harmless. The stray `reports/T-002-impl.tail.tmp` is now empty, and `*.tmp` is in `.gitignore`, so `git status --ignored` lists it as ignored (`!!`). It is not committed.
5. Fixes from the first real run:
   - **Typecheck:** `vitest/config` does not export `defaultServerConditions` in Vitest 5.1.2. All three Vitest configs (core, api and mcp) now import it from `vite`. I added `vite@8.4.0` to the root devDependencies because those configs import it directly. It was already in the tree as Vitest's peer and web's devDependency, at the same version, so the lockfile resolves a single copy.
   - **Lint:** Prettier rewrapped one line in `playwright.config.ts`.
   - No tests or checks were changed to make them pass.
6. **MCP zero tools: branch (a).** In SDK 1.32.2, the `McpServer` constructor calls `setToolRequestHandlers()` when `options.capabilities.tools` is set (`dist/esm/server/mcp.js:67-69`). `createServer()` now passes `{ capabilities: { tools: {} } }`. The server advertises `tools: { listChanged: true }`, and `tools/list` answers `{ tools: [] }`. I made the shared test helper stricter so it asserts exactly that: the capability is defined and the list is `[]`. It no longer accepts the "no capability" alternative. Branch (d) was not needed, so there is no deviation. Later `registerTool` calls reuse the same handler, because `setToolRequestHandlers` is idempotent.

## Plan-review changes applied in round 1 (review `reports/T-002-review.md`)
1. **Major 1:** `scripts/verify.sh` now sets `branch="${GITHUB_HEAD_REF:-$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")}"`. Nothing else in that block changed. In CI, `GITHUB_HEAD_REF` is the PR branch, so the protected-paths check runs against `origin/main...HEAD`, which `fetch-depth: 0` makes available.
2. **Major 2:** Branch (d) is implemented in `apps/mcp/src/zero-tools.test-helper.ts`, which both MCP tests share. The helper asserts one of two zero-tool states:
   - the server advertises no `tools` capability, and then `listTools()` must reject, so no hidden tool list is served;
   - or `listTools()` returns `[]`.

   *Superseded in round 2: branch (a) works, see Round 2 change 6.*
3. **Minor 3:** `.claude/**` is in ESLint's global ignores, and also in `.prettierignore`.
4. **Minor 4:** `stdio.test.ts` resolves `cwd` and the `main.ts` path to absolute paths from `import.meta.url`. Its timeout is 30 s.
5. **Minor 5:** Playwright's `webServer.command` builds core and web before `vite preview`, so `npm run test:e2e` works on its own. `CLAUDE.md` says this too.
6. **Minor 6:** I left `docs/WORKFLOW.md` and `.claude/` alone. The drift is listed under Open issues.

Other small changes to the plan:
- `health.test.ts` in core imports `./index.js` instead of the package's own name.
- web `preview` binds `--host 127.0.0.1`, so it matches Playwright's `baseURL`.
- `src/.gitkeep` is **not** removed yet. `git rm` was denied in round 2 as well. A human can delete it, or it can stay; it's harmless.

## Plan

### 0. Findings that shape the plan
1. **TypeScript 7 is the `latest` tag (7.0.2), but `typescript-eslint@8.74.0` requires `typescript >=4.8.4 <6.1.0`.** Plan: pin **TypeScript 6.0.3** (newest 6.0.x). Moving to TS 7 waits for typescript-eslint support. This is the one place "current stable" is not the npm `latest` tag.
2. **The current secrets check fails once `.env.example` is tracked.** `grep -E '(^|/)\.env($|\.)'` matches `.env.example`. The ticket requires `.env.example`, so the check needs a one-line exclusion for exactly `.env.example`. `.env` and every other `.env.*` file stay blocked. This is the only edit to the existing checks. It needs reviewer sign-off because the brief says to leave them unchanged.
3. **`.gitignore` `.env.*` also ignores `.env.example`.** Add `!.env.example` right after it. `.env` stays ignored.
4. **`@vitejs/plugin-react@6.3.0` requires `vite ^8`.** That matches Vite 8.4.0. **Vite 8 needs Node `^20.19 || >=22.12`.** Local Node is v24.20.0 and npm is 11.19.0.
5. **MCP SDK and zero tools.** In SDK 1.x, `McpServer` adds its `tools/list` handler only when the first tool is registered. A server with no tools may answer `tools/list` with *Method not found* instead of `[]`. The decision tree is in §3. The tests decide which branch we use.

### 1. Workspace layout
```
package.json                 root: private, workspaces, scripts, shared devDeps
.nvmrc                       24.20.0
tsconfig.base.json           shared strict compiler options
tsconfig.json                root files only: playwright.config.ts, tests/e2e/**
eslint.config.js             flat config, typed linting
.prettierrc.json / .prettierignore
playwright.config.ts
.env.example
packages/core/   package.json, tsconfig.json, tsconfig.build.json, vitest.config.ts, src/index.ts, src/health.ts, src/health.test.ts
apps/api/        package.json, tsconfig.json, tsconfig.build.json, vitest.config.ts, src/app.ts, src/server.ts, src/main.ts, src/*.test.ts
apps/mcp/        package.json, tsconfig.json, tsconfig.build.json, vitest.config.ts, src/server.ts, src/main.ts, src/*.test.ts
apps/web/        package.json, tsconfig.json, vite.config.ts, index.html, src/main.tsx, src/App.tsx
tests/e2e/       smoke.spec.ts
.github/workflows/verify.yml
```
- Package names: `@cg/core`, `@cg/api`, `@cg/mcp`, `@cg/web`. Root `workspaces` is an explicit list: `["packages/core", "apps/api", "apps/mcp", "apps/web"]`.
- `seed/`, `vercel.json`, and `packages/core` subfolders (ontology/, actions/, policy/, queries/, db/) are **not** created. Later tickets own them. Empty folders would only add noise.
- `src/.gitkeep` is removed because the workspaces replace the empty `src/` placeholder. **Reviewer:** say if you want to keep it.
- `@cg/core` exports `health(): { ok: true }`. The API uses it, so typecheck, test, build and runtime all prove the core wiring from day one.

### 2. Scripts

**Root `package.json`**
| Script | Command |
|---|---|
| `typecheck` | `npm run typecheck --workspaces --if-present && tsc -p tsconfig.json --noEmit` |
| `lint` | `eslint . && prettier --check .` |
| `format` | `prettier --write .` |
| `test` | `npm run test --workspaces --if-present` |
| `build` | `npm run build -w packages/core && npm run build -w apps/api -w apps/mcp -w apps/web` (core always builds first) |
| `test:e2e` | `playwright test` |
| `e2e:install` | `playwright install chromium` |

**Per workspace**
| Workspace | `typecheck` | `test` | `build` | `dev` | other |
|---|---|---|---|---|---|
| core | `tsc --noEmit` | `vitest run` | `tsc -p tsconfig.build.json` | — | — |
| api | `tsc --noEmit` | `vitest run` | `tsc -p tsconfig.build.json` | `tsx watch --conditions=@cg/source src/main.ts` (port 8787) | `start`: `node dist/main.js` |
| mcp | `tsc --noEmit` | `vitest run` | `tsc -p tsconfig.build.json` | `tsx --conditions=@cg/source src/main.ts` | `start`: `node dist/main.js` |
| web | `tsc --noEmit` | — (no unit tests yet) | `vite build` | `vite` | `preview`: `vite preview --port 4173 --strictPort` |

### 3. Dependencies (exact versions, checked with `npm view <pkg> version` on 2026-11-30)
| Package | Version | Where | Why the ticket needs it |
|---|---|---|---|
| typescript | **6.0.3** | root dev | Strict typecheck and builds (TS 7 blocked by typescript-eslint, §0.1) |
| @types/node | **24.19.4** | root dev | Node types that match the pinned Node 24 runtime (not `latest` 26.x) |
| tsx | 4.23.15 | root dev | `dev` scripts for api/mcp, and the stdio MCP test spawns `src/main.ts` |
| vitest | 5.1.2 | root dev | Unit tests for core, api and mcp (ARCHITECTURE §2) |
| @playwright/test | 1.65.1 | root dev | e2e smoke test (AC: `test:e2e`) |
| eslint | 10.16.0 | root dev | Lint (AC) |
| @eslint/js | 10.0.1 | root dev | `js.configs.recommended` in the flat config (peer `eslint ^10`) |
| typescript-eslint | 8.74.0 | root dev | TS parser and `strictTypeChecked` rules (peer `eslint ^10`, `typescript <6.1`) |
| prettier | 3.10.1 | root dev | Shared formatting (AC) |
| hono | 4.13.23 | api dep | HTTP framework, `/api/health` |
| @hono/node-server | 2.1.11 | api dep | Runs Hono on Node (peer `hono ^4`, Node >=20) |
| @modelcontextprotocol/sdk | 1.32.2 | mcp dep | MCP server, stdio transport, and test client (zod comes in as its own dependency) |
| react | 19.3.1 | web dep | Placeholder page |
| react-dom | 19.3.1 | web dep | Render |
| vite | 8.4.0 | web dev | Dev server and build |
| @vitejs/plugin-react | 6.3.0 | web dev | JSX transform (peer `vite ^8`) |
| @types/react | 19.3.3 | web dev | Types |
| @types/react-dom | 19.3.0 | web dev | Types |

**Left out on purpose:** zod (core will need it, but its first schema ticket adds it), eslint-config-prettier (no stylistic rules are on in ESLint 10 + typescript-eslint, so nothing conflicts), eslint-plugin-react-hooks (no hooks yet), globals (no JS files that need Node or browser globals), Tailwind, TanStack, Drizzle, PGlite, and anything for auth or the database. All versions are exact. `package-lock.json` is committed and CI uses `npm ci`.

### 4. Strict TypeScript and how workspaces reference core
`tsconfig.base.json`:
```jsonc
{ "compilerOptions": {
  "target": "ES2023", "lib": ["ES2023"], "module": "NodeNext", "moduleResolution": "NodeNext",
  "strict": true, "noUncheckedIndexedAccess": true, "noImplicitOverride": true,
  "noFallthroughCasesInSwitch": true, "noPropertyAccessFromIndexSignature": true,
  "exactOptionalPropertyTypes": true, "verbatimModuleSyntax": true, "isolatedModules": true,
  "forceConsistentCasingInFileNames": true, "skipLibCheck": true, "resolveJsonModule": true,
  "customConditions": ["@cg/source"], "types": [] } }
```
- Each workspace has a `tsconfig.json` that extends the base, has `noEmit` and includes `src` and its config files. **web** overrides these: `module: ESNext`, `moduleResolution: Bundler`, `jsx: react-jsx`, `lib: [ES2023, DOM, DOM.Iterable]`. api, mcp and core set `types: ["node"]`.
- The `tsconfig.build.json` in core, api and mcp extends the workspace config and sets: `noEmit: false`, `rootDir: src`, `outDir: dist`, `declaration: true` (core), exclude `**/*.test.ts`, **`customConditions: []`**. That makes production builds read core's `dist` instead of its source.
- `packages/core/package.json` exports:
  ```json
  "type": "module",
  "exports": { ".": { "@cg/source": "./src/index.ts", "types": "./dist/index.d.ts", "default": "./dist/index.js" } }
  ```
  - Typecheck, Vitest, Vite and tsx dev resolve `@cg/source`, which points to TS source. You don't need to build core first, and editors jump to source.
  - `node dist/main.js` and the build configs resolve `default`/`types`, which point to compiled output.
  - Later subpaths such as `./policy` and `./actions` get the same three-key entry. Nothing else is rewired.
- Vitest and Vite configs add the condition to the defaults: `resolve.conditions: ['@cg/source', ...defaultClientConditions]` (web), and `ssr.resolve.conditions: ['@cg/source', ...defaultServerConditions]` (api, mcp and core vitest). The node-environment tests use SSR resolution.
- Consumers declare `"@cg/core": "*"` in `dependencies`, so npm links the workspace.

### 5. Lint and format
- `eslint.config.js` contains:
  - global ignores (`**/dist`, `node_modules`, `coverage`, `playwright-report`, `test-results`, `runs`, `ledger`, `evals`)
  - `js.configs.recommended`
  - `tseslint.configs.strictTypeChecked` with `parserOptions.projectService: true`
  - `tseslint.configs.disableTypeChecked` for `*.js` files, so `eslint.config.js` itself still lints
- Prettier runs only on code. `.prettierignore` excludes `*.md`, `docs/`, `tickets/`, `reports/`, `briefs/`, `retros/`, `runs/`, `ledger/`, `evals/`, `tests/fixtures/`, `package-lock.json` and the build output folders. Existing docs keep their hand formatting, and `prettier --check .` can't fail on files this ticket doesn't own. `.prettierrc.json`: `{ "singleQuote": true, "trailingComma": "all", "printWidth": 100 }`.

### 6. How each acceptance criterion is proven (all run by `verify.sh`)
| AC | Proof |
|---|---|
| Workspaces, strict tsconfig, ESLint, Prettier, pinned versions | `npm run typecheck` and `npm run lint` pass. A reviewer reads `package.json` for exact versions (no `^` or `~`). |
| Root scripts | `verify.sh` calls each of them. |
| `GET /api/health` → `{ ok: true }` | `apps/api/src/app.test.ts`: `await app.request('/api/health')` returns status 200, JSON `{ ok: true }`, content-type JSON. **Curl equivalent:** `apps/api/src/server.test.ts` calls `start({ port: 0 })` from `server.ts`, which uses `@hono/node-server`, then makes a real `fetch('http://127.0.0.1:<port>/api/health')` and closes the server in `afterAll`. `main.ts` only calls `start({ port: 8787 })`, so importing never binds a port. A human can still run the ticket's `curl` against `npm run dev -w apps/api`. |
| web placeholder | `tests/e2e/smoke.spec.ts`: `page.goto('/')` → heading "Company Graph" is visible. The Playwright `webServer` runs `npm run preview -w apps/web`, so it serves the built bundle on `127.0.0.1:4173` with `reuseExistingServer: !process.env.CI`. The only project is chromium, with `forbidOnly` in CI. |
| MCP over stdio lists zero tools | `apps/mcp/src/server.test.ts`: `createServer()` plus `InMemoryTransport.createLinkedPair()` and an SDK `Client`, then `listTools()` → `{ tools: [] }`. `apps/mcp/src/stdio.test.ts`: `StdioClientTransport({ command: process.execPath, args: ['--conditions=@cg/source', '--import', 'tsx', 'src/main.ts'] })`, then `listTools()` → `[]`. The server name is `company-graph` (SPEC C-05). The server never writes to stdout; any logs go to stderr. |
| `verify.sh` order | §7. |
| CI workflow | §8. |
| `CLAUDE.md` Commands | Build round only: `scripts/verify.sh`, `npm test -w apps/api`, `npm run dev -w apps/api` / `-w apps/web` / `-w apps/mcp`, and the one-time `npx playwright install chromium`. |
| `.env.example`, `.env` ignored | §9. The secrets check in `verify.sh` proves no `.env` is tracked. |

**MCP zero-tools decision tree (settled by the test in step 3 below):**
- (a) If `new McpServer({ name: 'company-graph', version })` with `capabilities: { tools: {} }` already answers `tools/list` with `[]`, use that as-is.
- (b) If not, call `server.server.registerCapabilities({ tools: { listChanged: true } })` and check again.
- (c) **No** custom `setRequestHandler(ListToolsRequestSchema, …)`. `McpServer` would throw later when the first real tool registers its own handler, and that would break a later ticket.
- If (a) and (b) both fail, report it as an open issue rather than patch around the SDK.

### 7. New `scripts/verify.sh`
- Keep `set -euo pipefail`. The `structure` and `protected paths` blocks stay byte-for-byte the same.
- `secrets` changes only by adding a filter that ignores exactly `.env.example`: `git ls-files | grep -E '(^|/)\.env($|\.)' | grep -vE '(^|/)\.env\.example$'` (§0.2).
- New steps, in order, each with an `echo "== verify: <step>"` header:
  1. A guard: if `node_modules/` is missing, print "run npm ci first" and exit 1.
  2. `npm run typecheck`
  3. `npm run lint`
  4. `npm test`
  5. `npm run build`
  6. `npm run test:e2e`
- `set -e` stops at the first failure. The final line becomes `verify: OK`.
- `verify.sh` does **not** download browsers, so it has no network side effects. If Chromium is missing, Playwright's own error says to run `npx playwright install chromium`.
- The existing `tests/scripts/*.test.sh` are not run by `verify.sh` today. I leave that as is (out of scope) and log it as an open issue.

### 8. `.github/workflows/verify.yml`
```yaml
name: verify
on: { pull_request: { branches: [main] } }
permissions: { contents: read }
concurrency: { group: verify-${{ github.ref }}, cancel-in-progress: true }
jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }          # verify.sh diffs against main
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: npm }   # Node 24.20.0
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: bash scripts/verify.sh
      - if: failure()
        uses: actions/upload-artifact@v4
        with: { name: playwright-report, path: playwright-report/, retention-days: 7 }
```
- **Node is pinned to 24.20.0** through `.nvmrc`. That is the local version, on the Active LTS line. Root `engines.node` is `>=22.12.0`, Vite 8's floor.
- `bash scripts/verify.sh` doesn't depend on the executable bit.
- On a PR checkout, `HEAD` is detached, so the existing protected-paths check is skipped in CI because its branch regex doesn't match. That is pre-existing behavior and I leave it unchanged. Flagged for the reviewer.
- Action majors are `@v4`, the last versions I know. I can't query GitHub from this environment, so the reviewer may ask for newer majors or SHA pins.

### 9. `.env.example` (fake values, SPEC §5)
```
# API
DATABASE_URL=postgres://cg_user:fake-password@localhost:5432/company_graph
DEMO_MODE=true
DEMO_PASSCODE=fake-demo-passcode
SESSION_SECRET=fake-session-secret-replace-with-32-plus-random-chars
STALE_AFTER_DAYS=3
# MCP
CG_API_URL=http://localhost:8787
CG_AGENT_TOKEN=cg_agent_fake000000000000000000000000
```
`.gitignore` adds `!.env.example`, `coverage/`, `playwright-report/`, `test-results/` and `*.tsbuildinfo`. The `dist/` rule is already there.

### 10. Build order (tests first)
1. Root scaffold: `package.json`, `.nvmrc`, tsconfig base and root, ESLint and Prettier config, `.gitignore`, `.env.example`. Run `npm install` to create the lockfile with exact pins.
2. core: write `health.test.ts` first (red), then `health.ts` and `index.ts` (green), then core typecheck and build.
3. api: write `app.test.ts` and `server.test.ts` (red), then `app.ts`, `server.ts` and `main.ts` (green).
4. mcp: write `server.test.ts` and `stdio.test.ts` (red), then `server.ts` and `main.ts`, settling the decision tree in §6.
5. web, then e2e: write `smoke.spec.ts` (red because no app exists), then the Vite app, then `npx playwright install chromium` and `npm run test:e2e` (green).
6. `verify.sh` and the CI workflow, then `CLAUDE.md` Commands. Run `npm ci && scripts/verify.sh` from clean.
7. Check the ticket's Verify step without curl: the `server.test.ts` fetch replaces it. Starting `npm run dev` in the background isn't possible in this environment, so the human runs the curl.

### 11. Risks
| Risk | Mitigation |
|---|---|
| TS 6 vs 7 split (§0.1) | Pin 6.0.3 and record it. Upgrading is a one-line change once typescript-eslint supports TS 7. |
| MCP SDK zero-tools behavior (§0.5) | Decision tree in §6. The test decides. No handler hacks that later tickets would trip over. |
| Custom export condition not honored by some tool (Vitest SSR, tsx flag forwarding) | Fallback: a Vite/Vitest `resolve.alias` for `@cg/core` that points to the source. TS keeps using `customConditions`. Whichever one is used gets recorded in the report. |
| typed-lint performance or `projectService` not finding root files | The root `tsconfig.json` covers `playwright.config.ts` and `tests/e2e`. JS files skip type-aware rules. |
| Chromium download blocked in the headless run | `npx playwright install chromium` is allowed. If the network blocks it, I report e2e as not run instead of claiming a pass. |
| Port collisions in parallel worktrees | The API test uses port 0. The e2e preview uses `--strictPort` 4173 with `reuseExistingServer` locally. If another worktree holds 4173 it fails loudly instead of testing the wrong app. Later tickets can make the port configurable. |
| Secrets-check edit to an "unchanged" block (§0.2) | Minimal and explicit. Only the exact `.env.example` path is exempt. Needs reviewer approval. |
| Build round cost: many files plus installs | Planning took ~$0.6. The build should fit the remaining budget. No speculative files. |

## Done
Every file in the plan is written with the review changes applied, and in round 2 it is installed, compiled and verified. Tests came first in each workspace.
- Root: npm workspaces, strict `tsconfig.base.json`, a root `tsconfig.json` for the Playwright files, and flat ESLint config (`strictTypeChecked`, with `.claude/**` ignored). Prettier config and ignore file, and `.nvmrc` set to 24.20.0. All 19 dependencies are pinned to exact versions: the 18 in plan §3, plus `vite@8.4.0` declared at the root in round 2. `package-lock.json` is committed.
- `@cg/core`: `health()`, plus the `@cg/source` / `types` / `default` exports map.
- `@cg/api`: Hono `app` serving `GET /api/health`, `start({ port })` with `@hono/node-server` on 127.0.0.1, and `main.ts` on port 8787.
- `@cg/mcp`: `createServer()` (`company-graph`, tools capability declared, zero tools) and a stdio `main.ts` that logs to stderr only.
- `@cg/web`: Vite + React placeholder with an `<h1>Company Graph</h1>`.
- `tests/e2e/smoke.spec.ts` and `playwright.config.ts`. The web server builds first and previews on 127.0.0.1:4173.
- `scripts/verify.sh` runs structure → secrets (exempts only `.env.example`) → protected paths (`GITHUB_HEAD_REF` fix) → node_modules guard → typecheck → lint → test → build → e2e, under `set -euo pipefail`.
- `.github/workflows/verify.yml`: on PRs to `main`, it runs `npm ci`, installs Chromium with `playwright install --with-deps chromium`, then runs `bash scripts/verify.sh`. The Playwright report is uploaded on failure.
- `CLAUDE.md` has a new Commands section. `.gitignore` gains `!.env.example`, `coverage/`, `playwright-report/`, `test-results/`, `*.tsbuildinfo` and `*.tmp` (added in round 2).
- `.env.example` (round 2).

## Files changed
- New: `package.json`, `.nvmrc`, `tsconfig.base.json`, `tsconfig.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `playwright.config.ts`, `.github/workflows/verify.yml`, `tests/e2e/smoke.spec.ts`
- New: `packages/core/{package.json,tsconfig.json,tsconfig.build.json,vitest.config.ts,src/index.ts,src/health.ts,src/health.test.ts}`
- New: `apps/api/{package.json,tsconfig.json,tsconfig.build.json,vitest.config.ts,src/app.ts,src/server.ts,src/main.ts,src/app.test.ts,src/server.test.ts}`
- New: `apps/mcp/{package.json,tsconfig.json,tsconfig.build.json,vitest.config.ts,src/server.ts,src/main.ts,src/server.test.ts,src/stdio.test.ts,src/zero-tools.test-helper.ts}`
- New: `apps/web/{package.json,tsconfig.json,vite.config.ts,index.html,src/main.tsx,src/App.tsx}`
- New (round 2): `package-lock.json`, `.env.example`
- Modified: `scripts/verify.sh`, `.gitignore`, `CLAUDE.md` (Commands only), `docs/LEARNINGS.md` (L-004, and L-008 in round 2), `reports/T-002-impl.md`
- Modified in round 2: `package.json` (`vite` devDependency), the three `vitest.config.ts` files, `apps/mcp/src/server.ts`, `apps/mcp/src/zero-tools.test-helper.ts` (now stricter), `playwright.config.ts` (Prettier only), and `.gitignore` (`*.tmp`)

## Interfaces created or changed
- `GET /api/health` → `200 application/json { "ok": true }`. Dev port 8787.
- `@cg/core`: `health(): { ok: true }`, type `Health`.
- `@cg/api`: `start({ port }): Promise<{ port, close() }>`.
- `@cg/mcp`: `createServer(): McpServer` named `company-graph`, version `0.0.0`. It advertises `tools: { listChanged: true }`, and `tools/list` returns `[]`.
- Convention: the `@cg/source` export condition points at TS source for dev, test and typecheck. Production builds use `customConditions: []` and resolve `dist`.

## Deviations from spec
None. The MCP zero-tools behavior settled on branch (a): `tools/list` returns `[]`. Branch (d) was not used.

Differences from the ticket or brief, already approved in review:
1. TypeScript is pinned to 6.0.3, not 7.x, because of the typescript-eslint peer range.
2. The secrets check exempts exactly `.env.example`.
3. The ticket's curl Verify step is replaced by `apps/api/src/server.test.ts`, which does a real-socket fetch. A human runs the curl: `npm run dev -w apps/api` & `curl -s localhost:8787/api/health`.
4. The API port is fixed at 8787. There is no `PORT` variable because SPEC §5 doesn't list one.

## Self-verification
| Check | Command | Result (pasted output summary) |
|---|---|---|
All results are from round 2. The final run was `npm ci` followed by `bash scripts/verify.sh`, with every change staged, so the secrets check saw `.env.example` tracked.

| Check | Command | Result (pasted output summary) |
|---|---|---|
| npm install (lockfile) | `npm install` | pass: `added 236 packages, and audited 241 packages`, `found 0 vulnerabilities`. Re-run after adding root `vite`: `up to date, audited 242 packages` |
| Chromium | `npx playwright install chromium` | pass: `Chrome Headless Shell 159.0.8154.6 (playwright chromium-headless-shell v1255) downloaded` |
| npm ci | `npm ci` | pass: `added 237 packages, and audited 242 packages in 2s` |
| verify.sh: structure | `bash scripts/verify.sh` | pass: `== verify: repo structure` |
| verify.sh: secrets | 〃 | pass: `== verify: no secrets files committed` (with `.env.example` staged) |
| verify.sh: protected paths | 〃 | pass: `== verify: ticket branch leaves protected paths untouched` |
| verify.sh: typecheck | 〃 | pass: core, api, mcp and web `tsc --noEmit`, then root `tsc -p tsconfig.json`, no errors |
| verify.sh: lint | 〃 | pass: `All matched files use Prettier code style!` (ESLint printed no findings) |
| verify.sh: test | 〃 | pass: core `Tests 1 passed (1)`, api `Test Files 2 passed (2)` / `Tests 2 passed (2)`, mcp `Test Files 2 passed (2)` / `Tests 2 passed (2)` (in-memory and stdio zero-tools) |
| verify.sh: build | 〃 | pass: core, api and mcp `tsc -p tsconfig.build.json`; web `✓ built in 43ms` |
| verify.sh: e2e | 〃 | pass: `1 passed (1.4s)` (chromium smoke) |
| verify.sh: overall | 〃 | `verify: OK` |
| Exact pins | grep for `"^` or `"~` in every `package.json` | no matches |
| `.env` ignored / `.env.example` tracked | `git status --short --ignored` | `A  .env.example`. `.env` is covered by the first `.gitignore` rule (no `.env` file exists to list). `reports/T-002-impl.tail.tmp` is shown as `!!` (ignored) |
| Ticket curl | — | replaced by `apps/api/src/server.test.ts`, which does a real-socket fetch and passes. A human runs the curl |
| Round 1 failures fixed | first `verify.sh` run in round 2 | typecheck failed with `TS2305: Module '"vitest/config"' has no exported member 'defaultServerConditions'` (core, api, mcp). Lint then failed on Prettier in `playwright.config.ts`. Both are fixed (Round 2 change 5) |

## Open issues
**Needs a human (non-blocking)**
1. `git rm src/.gitkeep` was **denied** in this headless run, with the message "Permission to use Bash has been denied because Claude Code is running in don't ask mode". The file is still tracked and is harmless. A human can run `git rm src/.gitkeep`. I didn't use a workaround.
2. The empty, git-ignored `reports/T-002-impl.tail.tmp` can be deleted locally at any time.
3. npm 11 skipped install scripts for `esbuild@0.28.2` (postinstall) and `fsevents@2.3.3`, because they aren't covered by `allowScripts`. Every check passes without them, since esbuild ships platform binaries as optional dependencies. The coordinator can decide whether to approve them with `npm install-scripts approve`.

**Other non-blocking items**
- Doc drift: `docs/WORKFLOW.md:19` and `.claude/agents/architect.md:39` still say code lives in `src/`. The coordinator should fix these; they are out of scope for this ticket.
- `tests/scripts/*.test.sh` are not run by `verify.sh`. A later ticket could add them.
- The GitHub Actions majors stay at `@v4`, which are unverified from here and run on the Node 20 runtime. Bump them when that can be confirmed.
- Resolved by D-023: `npm install` and `.env.example` are now allowed headless (L-004). Only `git rm` is still denied (item 1 above).

## Mistakes and fixes (also logged in `docs/LEARNINGS.md`)
- L-004: The plan assumed `npm install` and writing `.env.example` were allowed. They are not. I stopped as blocked instead of using an alias such as `npm i`.
- I created a scratch file, `reports/T-002-impl.tail.tmp`, by mistake in round 1. In round 2 it was emptied and is now ignored through `*.tmp`.
- L-008 (round 2): round 1 code imported `defaultServerConditions` from `vitest/config`, which doesn't export it. That broke typecheck in all three Vitest configs. It is fixed by importing from `vite`, which is now an explicit root devDependency. The MCP branch was then settled by reading the installed SDK source rather than guessing.

## Cost
- see ledger
