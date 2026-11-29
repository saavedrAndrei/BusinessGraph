# Business understanding: Gate 1

*Status: APPROVED (G1, 2026-11-29). Owner: Andrei + business analyst (played by Claude in session). Changes need Andrei's approval.*
*Input: `docs/VISION.md`. Work backwards from value.*

## 1. First release in one sentence
> When a **teammate or project lead** needs to know where a project stands, they can **open one screen** and see **every person's done, now and next for each phase, written by the owners themselves**, so they **understand the project's state in under a minute without asking anyone**.

This is the narrowest slice of VISION §4.3 (Lanes) that still tests the core promise: status without status requests.

## 2. User and trigger
- **Reader (primary user):** a teammate or the project lead on a small FDE team (4 people, one customer project, two phases, different time zones).
- **Writer:** every team member owns and writes their own lane (VISION §5.3: "you own your lane"). Writing is a cost; reading is where the value lands.
- **Trigger:** before planning their own day, before a customer call, or when picking up work across a time-zone handoff. The pressure: the person who knows the answer is asleep or busy, and the question can't wait for standup.

## 3. Current workflow (last real case, fictionalized)
1. Lead needs to tell the customer whether Phase 1 ships this week.
2. Lead reads standup notes and Slack threads. They show what was **done**, not what is **now** or **next**.
3. Lead messages two engineers in other time zones and waits hours for answers.
4. Lead pieces the replies together and translates them for the customer.
- **Where it breaks:** "next" is never written down; status arrives late and on request; the picture lives in one person's head.
- **Workarounds today:** standups, ad-hoc Slack pings, personal to-do lists nobody else can see, a spreadsheet that goes stale.

## 4. Decision and action
- **Reader's decision:** "What is the state of this project and phase, who is working on what, and what should I do or ask next?"
- **Action that follows:** the reader plans their own next step, or contacts the right person about a specific item, instead of broadcasting "where are we?". The lead decides what to tell the customer (the customer update itself is out of scope for release 1).
- **Authority:** only the owner writes or edits their lane. Readers read. The system computes no score and makes no judgment about people.

## 5. Value

Release 1 is a **demo on a fictional 4-person FDE team**. It can prove *comprehension* and *update cost*. It cannot prove adoption; that is release 2+ evidence (VISION §9).

| Metric | Baseline today | Target (release 1) | How we measure | Owner |
|---|---|---|---|---|
| Time for a viewer to answer 3 status questions* | Same fictional state given as a Slack/standup export: viewer times themselves (expect several minutes; measure, don't assume) | **< 60 seconds**, all 3 correct | Timed demo with at least 3 viewers who didn't build it | Andrei |
| Accuracy of answers | Measured in the same baseline run | 3/3 correct for every viewer | Same test | Andrei |
| Time for an owner to add or move one item (next → now → done) | Writing a Slack status message (~1–2 min, to be timed) | **< 30 seconds** | Timed during demo prep and by viewers | Andrei |
| Agent answers the same 3 questions through the read-only MCP server (added 2026-11-29 with G2 draft) | n/a | 3/3 correct, each answer states how fresh the lane data is | Run the 3 questions through Claude connected to the MCP server | Andrei |
| Status questions needed | ≥ 1 message to someone per question | **0** | Count in the demo: did the viewer need to ask anyone? | Andrei |

\* The 3 questions: (1) What did *[person]* finish in Phase 1? (2) What is everyone working on right now? (3) What is planned next for Phase 2, and by whom?

## 6. Minimum data
- **Project:** one, with name and 2 phases.
- **People (actors):** 4 fictional team members. The model calls them *actors* from day one so agents can be lanes in v2 (VISION §11).
- **Lane:** one per actor in the project.
- **Item:** title (owner's own words), stage (`done` / `now` / `next`), phase, owner, created and last-changed timestamps.
- **History:** when an item changes stage, keep when it happened. "Done" is the past and must not silently disappear.
- **Freshness:** each lane shows when its owner last updated it, so readers can tell stale from current.
- **Entry:** manual, by the owner. Inference from git, Slack or calendars is out (VISION wants it eventually; it's the riskiest integration and not needed to test comprehension).
- **Source:** fictional seed data only (D-003).

## 7. Constraints
- **Permissions and trust (VISION §5):** only the owner can create, edit or move items in their lane, enforced on the server, not just hidden in the UI. No activity metrics, no per-person scores, no rankings.
- **Fictional data only:** no client data, real colleague names or real project names (D-003).
- **Deadline, weekly hours, monthly budget:** *open, Andrei to set* (ROADMAP Part 1 §4). Needed before G4 so tickets get budgets.

## 8. Riskiest assumptions (what would kill this?)
1. **Owners keep their lane current by hand.** If adding an item costs more than a Slack message, lanes go stale and readers stop trusting them. Release 1 tests the cost (< 30 s); only real use tests the habit.
2. **Done / now / next is enough to judge where a project stands.** Without "blocked" or estimates, a reader may still need to ask. The demo shows whether the 3 questions are answerable; if not, "blocked" moves into release 2 first.
3. **One screen beats standup.** If the lane view isn't clearly faster than the Slack baseline, the core promise fails. The baseline comparison in §5 tests this directly.
4. **A fictional demo convinces anyone.** It proves the concept, not the need. The next step after release 1 is one real team (outside Fourth Age) using it weekly.

## 9. Out of scope for release 1
- "Blocked on" and cross-lane dependencies (release 2 candidate, first in line if assumption 2 fails)
- Agents as lanes (v2)
- Owner estimates, target dates and computed "on track" status
- Lead view of phase health beyond reading the lanes
- Customer update drafts
- The Guide, inference from tools, integrations (Slack, git, calendar)
- Agent Commons, Value Ledger, signals
- Multiple projects, departments, org-level views
- Notifications

## Open questions for Andrei
1. Deadline for release 1, weekly hours, monthly and per-ticket budget.
2. Who are the 3 demo viewers, and can they do the Slack-export baseline too?
3. Should a "done" item be editable or deletable by its owner, or is it locked once done (audit vs. owner freedom)?

## Approval
- [x] G1 approved by Andrei on: 2026-11-29
