# Company Graph

*Working name.* A living graph of people, agents, projects and value, so teams coordinate without asking for status and companies learn where value comes from. See [docs/VISION.md](docs/VISION.md).

This repo is two things at once:

1. **The product:** Company Graph v1 (people lanes for one FDE team).
2. **The agentic engineering system that builds it:** a coordinator, specialist agents, artifacts, gates, self-verification, a compounding loop and a cost ledger.

The system is part of the deliverable. Every build round is measured.

## Start here

| If you want to… | Read |
|---|---|
| Understand how we work (phases, gates, loop, roles) | [docs/WORKFLOW.md](docs/WORKFLOW.md) |
| See how the agent system is wired (agents, scripts, hooks, evals, learning loop) | [docs/AGENT-SYSTEM.md](docs/AGENT-SYSTEM.md) |
| Understand what we're building and why | [docs/VISION.md](docs/VISION.md) → [docs/BUSINESS.md](docs/BUSINESS.md) |
| See what's left to set up and the build sequence | [docs/ROADMAP.md](docs/ROADMAP.md) |
| See what's happening right now | [TASKS.md](TASKS.md) |
| See how the build is performing | [ledger/metrics.md](ledger/metrics.md) |

## Map of the repo

```
company-graph/
├── README.md              you are here (humans)
├── CLAUDE.md              standing rules every agent loads (keep short)
├── TASKS.md               the board: done / now / next / blocked (coordinator only)
├── .claude/
│   ├── settings.json      permissions shared by all agents
│   ├── agents/            agent definitions: role, tools, model (next step)
│   ├── skills/            reusable procedures, grown by the compounding loop
│   └── hooks/             scripts that enforce rules automatically
├── docs/
│   ├── VISION.md          north star (stable)
│   ├── WORKFLOW.md        operating manual for the agent system (stable)
│   ├── ROADMAP.md         setup checklist + build sequence
│   ├── diagrams/          vision + workflow diagrams (HTML, made with diagram-design)
│   ├── BUSINESS.md        Gate 1: user, decision, value, metrics
│   ├── ARCHITECTURE.md    Gate 2: stack, data model, components
│   ├── SPEC.md            Gate 3: release scope, user stories, contracts, acceptance criteria
│   ├── DECISIONS.md       decision log (append-only)
│   └── LEARNINGS.md       failure log (append-only, feeds the weekly retro)
├── tickets/               one file per ticket: story, criteria, depends on, verify, budget, plan
├── reports/               one report per ticket per role: impl, test, review, security
├── evals/golden/          protected cases that define "done" (human-edited only)
├── ledger/
│   ├── costs.csv          cost per agent run (append-only)
│   └── metrics.md         scoreboard per release
├── retros/                weekly compounding-loop output
├── scripts/verify.sh      the single verification entry point
└── src/                   product code (after Gate 2)
```

## Rules of the repo

- Fictional data only.
- Nothing important lives only in a chat. If it matters, it's in a file here.
- Every artifact has one owner and one update rule (see the table in `docs/WORKFLOW.md`).
