# Architecture: Gate 2

*Status: DRAFT, not started. Owner: architect agent. Approval: Andrei (G2).*
*Input: `docs/BUSINESS.md` (approved). Choose the simplest architecture that serves the v1 journey.*

## 1. Overview
- One-paragraph description and a component diagram.

## 2. Stack
| Layer | Choice | Why | Alternative rejected |
|---|---|---|---|
| Frontend | | | |
| API | | | |
| Database | | | |
| Auth / permissions | | | |
| Hosting | | | |
| Agent runtime (later) | | | |

## 3. Data model
- Core entities (actors = person or agent from day one), keys, relationships, cardinality.

## 4. Permissions model
- Who can see what (individual, lead, management, CEO). Enforced on the server.

## 5. Verification
- What `scripts/verify.sh` will run: tests, type check, lint, build, end-to-end.

## 6. Risks and trade-offs
-

## 7. Decisions to log
- Each major choice also goes in `docs/DECISIONS.md`.

## Approval
- [ ] G2 approved by Andrei on: ____
