# Architecture: Gate 2

*Status: APPROVED v2 (G2, 2026-11-29). Owner: architect agent (`.claude/agents/architect.md`), drafted by Claude with Andrei on 2026-11-29. Approval: Andrei (G2).*
*Input: `docs/BUSINESS.md` (approved G1). The simplest architecture that serves release 1, on a core that will not need rewriting.*

*v2 changes from v1: separate TypeScript backend service (not inside Next.js); read-only MCP server in release 1; glossary added. Hosting stays Vercel + Neon (Andrei agreed).*

## 0. The idea

Deploy it the way a Foundry project is deployed, without Foundry:

```
Data sources        R1: people writing their own lanes in the app
                    later: git, Slack, calendar (ingested through actions, with provenance)
       │  only through governed ACTIONS (validated, permission-checked, logged)
       ▼
SINGLE SOURCE OF TRUTH   our ontology: typed objects + links + append-only event log (Postgres)
       │
       ├── API ──────────► React/TypeScript web app   (people)
       └── MCP server ───► agents, e.g. Claude          (context = read tools; writes in v2)
```

We have no Foundry Ontology, so we build its three load-bearing parts ourselves: a **typed data model** (ontology), **actions** as the only write path, and **governed interfaces** for people (API) and agents (MCP). Everything else is added when a release needs it.

### Glossary
| Term | Meaning here |
|---|---|
| **SSOT** (single source of truth) | The one place each fact is officially stored. Here: our Postgres database. No screen, agent or spreadsheet keeps its own copy of the truth. |
| **Ontology** | Our data model of the real things in the work: actors, projects, phases, lanes, items, and how they link. |
| **Action** | A named, typed operation (e.g. `item.move`) that validates input, checks permission, changes state and writes an event, all in one transaction. The only way data changes. |
| **Event log** | Append-only record of every action: who, what, when, before/after. Gives history, audit and "done on" dates. |
| **Actor** | Anyone who acts: a person, or (v2) an agent. Agents are actors with scoped permissions, never a back door. |
| **MCP** (Model Context Protocol) | Open protocol that lets an AI agent discover and call tools. Our MCP server gives agents governed context (read tools now, actions later). |

### Patterns we borrow (publicly described), and our equivalent
| Pattern | From | Ours |
|---|---|---|
| Ontology: object and link types as the shared model | Palantir Foundry | `packages/core/ontology` (Zod types + Drizzle schema) |
| Action types: the governed write path, audited | Palantir Foundry | `packages/core/actions` registry + event log |
| Security enforced by the platform, not the app | Palantir Foundry | `packages/core/policy`, called by every action and query |
| Apps as projections of the ontology | Foundry Workshop / OSDK | React app reads through the API, never the database |
| Agents use governed tools, not raw data access | Foundry AIP; MCP (Anthropic) | MCP server is a client of the API with an agent token; no database credentials |
| Evals define done; humans hold consequential actions | Anthropic / OpenAI forward-deployed practice | Golden cases in `verify.sh`; agents read in R1, act only with approval later |

## 1. Components

```
┌─────────────────────┐        ┌──────────────────────────────────────┐
│ apps/web            │  HTTP  │ apps/api  (Node + Hono, TypeScript)  │
│ React + TS (Vite)   ├───────►│  REST/JSON routes, session auth      │
│ static build        │        │  serves web build in production      │
└─────────────────────┘        │            │                         │
┌─────────────────────┐  HTTP  │  ┌─────────▼────────────────────┐    │
│ apps/mcp            ├───────►│  │ packages/core                │    │
│ MCP server (TS SDK) │ agent  │  │ ontology · actions · policy  │    │
│ read-only tools     │ token  │  │ queries · db (Drizzle)       │    │
└─────────▲───────────┘        │  └─────────┬────────────────────┘    │
          │ stdio              └────────────┼─────────────────────────┘
   Claude / any MCP client                  ▼
                                      Postgres (SSOT)
```

- **packages/core**: the product. Framework-free TypeScript: ontology, actions, policy, read queries, database access. Every rule lives here once.
- **apps/api**: thin HTTP adapter over core. Authenticates the caller (person session or agent token), resolves the actor, calls core. The only process with database credentials.
- **apps/web**: React UI. Calls the API with a typed client. Contains no business rules.
- **apps/mcp**: MCP server exposing read tools. It calls the API with an agent token, so agents get exactly the permissions the API grants that actor, and every agent request passes the same policy and logs.

## 2. Stack

| Layer | Choice | Why | Alternative rejected |
|---|---|---|---|
| Language | TypeScript (strict) everywhere | One language; shared types across web, API and MCP; agents write it well | Python backend: closer to PySpark/AI tooling, but two languages and duplicated types |
| Repo shape | npm workspaces monorepo (`apps/*`, `packages/*`) | One repo, one `verify.sh`, shared core | Separate repos: coordination cost for no gain |
| Frontend | React + TypeScript, built with Vite; Tailwind; TanStack Query for server state | Industry default; static build runs anywhere; no second server | Next.js: brings its own server layer we no longer need once the backend is separate |
| Backend | Node.js + Hono | Small, typed, standards-based (Fetch API), runs on Node, containers, or edge; Zod validation built in; typed client for the web app | Fastify/Express: fine but less type-sharing; NestJS: heavy for this size |
| Validation / contracts | Zod schemas in core, shared by API, web and MCP tool inputs | One definition of every input and output | Hand-written checks per layer |
| Database (SSOT) | Postgres + Drizzle ORM + SQL migrations | Relational links, transactions, JSONB events; scales to company size; standard everywhere | SQLite: painful to migrate later; graph DB: not needed at this scale |
| Tests database | PGlite (Postgres in-process) | Real Postgres dialect, fresh DB per test file, no Docker needed for agents' test runs | Shared Docker DB for tests: slow, flaky across parallel worktrees |
| Agent interface | MCP server with the official TypeScript SDK; stdio transport in R1 | Any MCP client (Claude Desktop/Code) can use it locally; read-only scope keeps risk low | Remote HTTP MCP in R1: needs OAuth and hosting; not needed for the demo |
| Auth | People: demo sign-in (pick a fictional actor, passcode-gated, signed httpOnly cookie). Agents: per-actor API token, hashed in DB, `read` scope. Both behind an `AuthProvider` interface | Fictional users only in R1; real identity (OIDC) replaces it before real users | Full OIDC now: work without demo value |
| Hosting | **Vercel** (web static build + Hono API as functions) and **Neon** (managed Postgres) | Least ops for a solo builder; free tiers likely cover the demo; Neon database branches can match agent branches. Hono and Postgres are standard, so the same code can move to containers or a customer's cloud later | Containers on a VM or container host now: more ops, no demo value yet. *Free-tier limits and Hono-on-Vercel setup verified at scaffold.* |
| Local dev | API on Node + local Postgres (PGlite or Docker), Vite dev server | Runs fully offline; no cloud needed to develop or test | — |
| Tests | Vitest (core, API, MCP tools); Playwright (journey + golden cases) | Vitest already used on Andrei's site; Playwright drives the real UI | Manual checks |
| Package manager | npm | Matches Andrei's site | pnpm |

Versions are pinned at scaffold time from current releases.

## 3. Data model (the ontology)

Every table carries `org_id` (one fictional org in R1); retrofitting tenancy later is expensive.

| Object | Key fields | Links | Notes |
|---|---|---|---|
| **Actor** | `id`, `org_id`, `kind` (`person` \| `agent`), `display_name`, `owner_actor_id` | agent → owning person | R1: 4 people + 1 read-only status agent owned by the lead |
| **Project** | `id`, `org_id`, `name` | Phases, Members | One project in R1 |
| **Phase** | `id`, `project_id`, `name`, `ordinal` | Project | Two phases |
| **ProjectMember** | `project_id`, `actor_id`, `role` (`member` \| `lead`) | Actor ↔ Project | Drives read permission |
| **Lane** | `id`, `project_id`, `actor_id`, `parent_lane_id`, `last_updated_at` | unique per (project, actor) | `parent_lane_id` unused in R1: v2 agent lanes branch from their person's lane |
| **Item** | `id`, `lane_id`, `phase_id`, `title`, `stage` (`next`\|`now`\|`done`), `position`, `version`, timestamps | Lane, Phase | `version` = optimistic concurrency |
| **Event** | `seq`, `id`, `org_id`, `occurred_at`, `actor_id`, `action`, `object_type`, `object_id`, `payload` (before/after) | any object | Append-only; never updated or deleted |
| **ActorToken** | `id`, `actor_id`, `token_hash`, `scopes`, `created_at`, `revoked_at` | Actor | Agent credentials; plaintext shown once at creation |

Current state lives in normal tables for fast reads; every action also appends an Event in the same transaction. That gives audit and history without full event sourcing, and a log ready to stream to signals later.

Not modelled yet (on purpose): dependencies/blocked, estimates, outcomes/value, agent registry.

## 4. Actions (the only write path; humans only in R1)

| Action | Precondition (server-checked) | Effect |
|---|---|---|
| `item.create` | caller owns the lane; title 1–200 chars; phase belongs to the project | Item + lane freshness + event |
| `item.rename` | owns the lane; version matches | title change + event (before/after) |
| `item.move` | owns the lane; version matches | stage change + event (from/to, time = "done on" date) |
| `item.delete` | owns the lane; **rule for `done` items open** (BUSINESS Q3) | removed from state; event keeps the record |

Each action = Zod input + `authorize(actor, input)` + `apply(tx, input)`. Seed data is created by calling these actions as the fictional actors, so every demo reset exercises the write path.

## 5. MCP server (release 1: read-only)

| Tool | Returns | Answers |
|---|---|---|
| `list_projects` | projects the agent's owner can see | "Which projects exist?" |
| `get_project_board` | phases × lanes × items, with each lane's last update | "Where does Phase 2 stand? What is everyone doing now?" |
| `get_lane` | one actor's done / now / next | "What did Ana finish in Phase 1?" |
| `get_item_history` | an item's events (stage changes with dates) | "When was this done?" |

- Tool descriptions and outputs are compact, structured JSON with freshness, so the agent can say how current its answer is.
- The agent sees **at most what its owning person can see**. No write tools in R1.
- Tool output is data, not instructions: item titles are user content and are returned as data fields, never as prompt text (prompt-injection hygiene).

## 6. Permissions

Enforced in `packages/core/policy` for every action and query. UI hiding is convenience only.

| Who | Read | Write |
|---|---|---|
| Project member / lead | All lanes and items of their projects, with freshness | Only their own lane |
| Non-member | Nothing in that project | Nothing |
| Agent actor (R1) | What its owner can read, via `read` scope | Nothing |
| Agent actor (v2+) | Same | Its own lane via actions; consequential actions need human approval |

No per-person metrics, scores or rankings exist (constitution §1, §9). Demo sign-in lets anyone with the passcode act as any fictional actor: acceptable only with fictional data; replacing `AuthProvider` is a hard precondition for real users.

## 7. Repository layout (scaffold ticket after G2)

```
packages/core/   ontology/ actions/ policy/ queries/ db/ (schema, migrations)
apps/api/        Hono routes, auth adapters, serves web build
apps/web/        React app
apps/mcp/        MCP server (stdio), API client
seed/            fictional org, project, 4 people, 1 agent, items (via actions)
tests/e2e/       Playwright journey + golden cases
vercel.json      web + API deployment config
```

## 8. Verification

`scripts/verify.sh`, failing on first error:
1. Structure + no secrets (exists)
2. `npm run typecheck` (all workspaces, strict)
3. `npm run lint`
4. `npm test`: core (actions, policy, queries on PGlite), API routes, MCP tools (in-process MCP client against a test API)
5. `npm run build`
6. `npm run test:e2e`: Playwright on the built app with seeded data, including `evals/golden/`

Must-have tests from day one: an actor cannot write another's lane (direct API call, not via UI); every action writes exactly one event; stale `version` rejected; an agent token cannot call any write route; an agent cannot read a project its owner can't; the board returns every member's lane, even empty.

## 9. How this scales (seams now, services later)

| When | Change | Already prepared by |
|---|---|---|
| Release 2 (blocked, real team) | `Dependency` link type; real OIDC auth | Same action pattern; `AuthProvider` |
| Customer-hosted deployment | Package API + web as containers on the customer's cloud with their Postgres | Hono and Postgres are platform-neutral; nothing in core depends on Vercel or Neon |
| v2 (agents as lanes) | Agent write tools via actions; agent lanes with `parent_lane_id`; remote MCP over HTTP with OAuth | `Actor.kind`, tokens with scopes, MCP calling the API |
| v3 (Agent Commons) | Agent registry, visibility levels, attribution | Event log records who did what; policy extends |
| Integrations | Ingest workers propose/apply items through actions, with provenance | Single write path |
| Company scale | Multi-org, Postgres row-level security, read models for heavy views, event stream for signals and Value Ledger | `org_id` everywhere; ordered event log; stateless API scales horizontally |

## 10. Risks and trade-offs

1. **Three apps instead of one** (web, api, mcp). More setup than a single Next.js app. *Accepted:* it keeps the core framework-free and makes agents first-class clients from R1.
2. **Demo auth mistaken for security.** *Mitigation:* passcode, fictional data only, hard precondition before real users.
3. **Prompt injection through item titles** read by agents. *Mitigation:* read-only tools in R1; titles returned as data fields; no tool chains that act on read content.
4. **PGlite vs. server Postgres differences.** *Mitigation:* standard SQL only; run migrations against real Postgres in CI.
5. **Platform tie-in (Vercel/Neon).** *Mitigation:* core and API use standard Node/Fetch and plain Postgres; no Vercel- or Neon-only features in core.
6. **Over-modelling** (`org_id`, events, tokens, `parent_lane_id`). *Accepted:* cheap now, expensive later; nothing else built ahead.

## 11. Decisions to log (coordinator appends after G2)

- **D-005** Our Postgres database is the single source of truth; integrations later write through actions.
- **D-006** Ontology core + actions as the only write path + append-only event log, in one framework-free package.
- **D-007** Stack: TypeScript monorepo; React (Vite) web; Node + Hono API; Postgres + Drizzle; Zod; Vitest; Playwright.
- **D-008** Agents are actors: MCP server calls the API with scoped tokens, never the database. Read-only in R1.
- **D-009** Demo auth behind `AuthProvider`; replaced before any real user or data.
- **D-010** Hosting: Vercel (web + API) and Neon (Postgres); code stays platform-neutral so it can move to containers.

## 12. Post-G2 setup work (for the ticket writer)

- Scaffold workspaces per §7; pin versions; npm scripts typecheck, lint, test, build, test:e2e.
- Fill `scripts/verify.sh` per §8; update `CLAUDE.md` commands.
- Hooks: lint/format after edit; block "done" if `verify.sh` fails.
- Local run (API + Postgres + Vite); Vercel + Neon project setup (Andrei creates the accounts); seed + demo reset.
- CI running `verify.sh` on pull requests.

## Open questions for Andrei

1. `done` items: locked, or editable/deletable by the owner?
2. Is a shared demo passcode acceptable for the demo viewers?
3. The R1 agent demo: is Claude Desktop/Claude Code connecting over local stdio enough, or must viewers use the agent without installing anything (that would need remote MCP and hosting)?

## Approval
- [x] G2 approved by Andrei on: 2026-11-29
