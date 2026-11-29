# Decision log

*Append-only. Never edit old entries; add a new entry that supersedes them.*

Format:
```
## D-NNN: <title> (YYYY-MM-DD)
- Decision:
- Why:
- Alternatives considered:
- Decided by: Andrei | <agent> (approved by Andrei)
- Supersedes: D-xxx (if any)
```

---

## D-001: Build with an artifact-based agent system (2026-11-29)
- Decision: The product is built by a coordinator plus specialist agents that coordinate through files in this repo. Phases, gates and rules are in `docs/WORKFLOW.md`.
- Why: Handing off execution while keeping ownership needs a shared memory, an audit trail, and objective checks.
- Alternatives considered: one long chat session; agents handing off through chat summaries only.
- Decided by: Andrei

## D-002: Spec is the single source of truth (2026-11-29)
- Decision: Dependent tickets read the spec, their ticket and the merged code, not other agents' reports. Any deviation must be folded into `SPEC.md` before dependent tickets start.
- Why: One source of truth and smaller briefs.
- Alternatives considered: next agent reads previous agents' reports.
- Decided by: Andrei

## D-003: Fictional data only (2026-11-29)
- Decision: No client data, real colleague names or real project names, until a demo earns approval at Fourth Age.
- Why: Confidentiality and IP.
- Decided by: Andrei
