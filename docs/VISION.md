# Company Graph: Vision

*Working name. Status: vision, pre-build. Written 2026-11-27 from the Council brainstorm (Thiel, Griffin, Dario) with Andrei.*

> **A company that knows itself: every person, every agent, every project and every dollar on one living graph, so the whole organization coordinates, learns and allocates itself in real time, and everyone can see why their work matters.**

---

## 1. Where this comes from

This idea didn't start in a market report. It started on a real FDE team.

- Four forward-deployed engineers, two phases, one customer project. Each engineer owns their stream completely, often in different time zones.
- Status lives in standups and Slack threads. You learn what was **done**. You don't learn what is **next**, who is **blocked on whom**, or whether the project as a whole is **on track**.
- When a phase slips or can ship early, the customer should know right away. Instead, someone has to ask for status, piece the answer together, and translate it.
- At the same time, everyone is building **agents**. They get shared through a repo link or a chat message, and then they're lost. The knowledge inside them never compounds. But sharing them with *everyone* doesn't make sense either. The value is in sharing them **strategically**: with your team, your department, your company.

The underlying pattern: **a company's knowledge and effort are scattered across people, threads and agents, and nobody can see the whole.** In a world where every person runs several agents, that gap gets wider every month.

---

## 2. The shift that makes this possible now

Companies exist because coordinating inside them is cheaper than coordinating through the market (Coase). For a century, that coordination ran through meetings, managers, status reports and org charts. All of them are slow, lossy and political.

AI changes three things at once:

1. **Coordination can become almost free.** An agent can hold the full structure of a company in context: people, projects, phases, dependencies, customers. It can keep that picture current without anyone writing a report.
2. **Each person becomes a team.** Every individual now runs several agents in parallel. A company of 50 people is really an organization of 50 humans and hundreds of agents, and today nobody can see it.
3. **Work can be connected to value.** When effort (hours, agent runs, cost) and outcomes (deliveries, customer results, revenue) live in one graph, a company can finally answer: *what is actually creating value here?*

The companies that make that structure visible, shared and self-improving will operate at 10–20× the leverage of those that don't. This product is how they do it.

---

## 3. The utopia: three lenses, one system

The Council looked at this from three independent angles. The vision only works if it satisfies all three at the same time.

| Lens | Utopia | What it contributes |
|---|---|---|
| **Thiel: Zero to One** | *The company that knows itself.* One living Company Graph that links people, agents and projects to the value they produce. | The **core object** and the defensibility: a graph that compounds inside each company over time. |
| **Griffin: Play to Win** | *Every hour is a position.* Projects are positions; hours and agent runs are capital, moved weekly to whatever is winning. | The **scoreboard**: P&L per project, ROI per agent, speed of reallocation. |
| **Dario: Machines of Loving Grace** | *Context has no passport.* Everyone, in any time zone or role, sees why their work matters and gets credit for the value they create. | The **trust layer**: attribution, consent, permissions, human authority, protection of individuals. |

**The merged principle:** the product serves **the company as a whole**. The CEO, managers, leads and every individual worker each see the same truth at a different height, through permissioned views. It measures **value, not activity**. It measures **everything, fast**, but reports on **teams** so individuals are protected. Shared agents are a **compounding asset**: ranked by ROI, while also **attributed, consented and permissioned**.

---

## 4. The product, in its most complete form

### 4.1 The Guide: one agent to enter the company
Every person talks to one main agent. It already knows how the company is structured end to end: customers → projects → phases → products → teams → people → agents.

- A new hire, or someone joining a project, just talks to it. The Guide asks a few questions and **places them**: this is your project, your phase, your team, the outcome you serve, who you depend on, and who depends on you.
- Ask it anything about the organization: *"Who has solved this before?" "What's blocking Phase 2?" "Is there an agent that already does this?"*
- It keeps the graph current from conversations and connected tools, so nobody writes status reports.

### 4.2 The Company Graph
The single source of truth for **how work is organized and how it connects to value**.

- **Nodes:** customers, projects, phases, products, teams, people, agents, work items, decisions, outcomes.
- **Edges:** owns, works on, depends on, blocks, built, reused, delivered, produced value for.
- Every view in the product is a projection of this one graph. Nobody keeps a separate spreadsheet of the truth.

### 4.3 Lanes: see the work moving
The view that started it all: work shown like **git branches**.

- Each actor has a lane per project and phase: **done** (the past, captured automatically from tools), **now** (what's in progress), **next** (declared future work), and **blocked on** (explicit links to someone else's work).
- An actor can be a **person or an agent**. A person's lane branches into their agents' lanes, so you see a human and their whole fleet moving together.
- Dependencies cross lanes. You can see at a glance that your Phase 1 delivery unblocks a colleague's Phase 2 work, and plan in parallel across time zones.
- Each update takes seconds, and most of it is inferred.

### 4.4 Agent Commons: agents become company capital
Every agent anyone builds is registered: what it does, who built it, what it can access, how it performs.

- **Visibility levels:** private → team → department → company. The creator chooses, with consent.
- **Attribution:** whenever someone reuses your agent, the credit flows back to you. Building an agent the whole company uses becomes visible career value.
- **Ranking:** usage, reuse, success rate, cost per outcome. The best agents get promoted across the company. Weak ones get improved or retired.
- **Provenance and permissions:** every reused agent carries what it's allowed to touch, and that's enforced on the server, not in the UI.
- Result: the company's knowledge **multiplies** instead of getting lost in chat threads.

### 4.5 Value Ledger: connect effort to outcomes
- Inputs: hours (reported by teams), agent spend (tokens, compute), tool and infrastructure costs.
- Outputs: deliveries, customer outcomes, revenue and margin from the financial systems.
- **Per project, per phase, per agent:** what did we invest, and what did we get back?
- Leadership sees which projects are creating value, which aren't, and where one more person or one more agent would move the result most.

### 4.6 Signals and loops: the company improves itself
- **Customer truth, early:** when a phase is ahead or behind, the Guide drafts the customer update for the lead to approve. Nobody has to ask for status.
- **Help where it's needed:** when a team is blocked or late, the system shows who has the context, or the agent, to help.
- **Reallocation:** a weekly brief for leadership (double down, fix, stop), with the evidence and the trade-offs.
- **Learning:** every finished project feeds back into the graph: what worked, which agents mattered, how long things really took. Estimates get better with every project.

### 4.7 Views by height (same truth, different permissions)
| Who | What they see | The decision it improves |
|---|---|---|
| **Individual** | Their lanes, their dependencies, agents they can reuse, credit for their work | *What should I do next, and who can I help or ask?* |
| **Project lead** | Phases, lanes, risks, dependencies, customer update drafts | *Are we on track, and what do we tell the customer?* |
| **Management** | Team-level throughput, value per project, the Agent Commons | *Where do we add help, agents, or focus?* |
| **CEO** | The Company Graph, the Value Ledger, reallocation signals | *Where do we invest, what do we stop, what is our real advantage?* |

---

## 5. The constitution: trust is what lets this work

A system with this much visibility is either the most trusted tool in the company or the most feared one. These rules are part of the product, not policy added later.

1. **Measure value, not activity.** No keystroke, commit or message counts as a performance metric.
2. **Teams by default, individuals by consent.** Management sees team-level numbers. Individual detail is visible to the person, their direct collaborators, and anyone they choose.
3. **You own your lane.** People write their own now and next, in their own words. Estimates are the owner's commitment, not a score computed about them.
4. **Credit follows the work.** Attribution for people and agents is automatic and permanent.
5. **Sharing is consented.** Nothing becomes team, department or company-visible without its creator's choice.
6. **Humans hold authority.** Agents suggest, draft and prepare. Consequential actions (customer communication, reallocation, anything about people's roles) need a human decision.
7. **Explain everything.** Every signal shows its evidence and can be challenged.
8. **Permissions are enforced on the server.** Hiding something in the UI is not security.
9. **No automated decisions about people.** The system never decides on hiring, firing, pay or performance.

---

## 6. Why 10–20×, not 2×

The claim isn't that one feature makes a company 10× better. It's that several multipliers **compound** on the same organization at the same time:

| Lever | Today | With the Company Graph |
|---|---|---|
| **Agent leverage** | Each person uses their own agents; others rebuild the same thing | Agents built once, reused across the company, improved by ranking |
| **Coordination cost** | Meetings, status threads, someone chasing updates | The graph stays current; nobody asks for status |
| **Context access** | Depends on time zone, seniority, which meetings you attend | Anyone sees why their work matters, within permissions |
| **Allocation speed** | Re-planned quarterly from opinions | Re-planned weekly from evidence |
| **Learning** | Each project starts from zero | Each project makes the next one faster and more accurate |
| **Customer trust** | Status on request, surprises at delivery | The truth delivered early, both good and bad news |

**Hypothesis, not data:** if each lever gives a modest gain, the effect multiplies rather than adds. Six levers at about 1.5× each compound to more than 10×. Whether this holds is the thing the product has to **prove**, project by project, with measured numbers. This document doesn't claim it already does.

---

## 7. Horizons

### Within 1 year: prove it on one team
- **v1:** people lanes for one project with phases (done / now / next / blocked, dependencies, owner estimates), a lead view of whether each phase is on track, and draft customer updates. Built outside Fourth Age, with fictional demo data.
- **v2:** agents as lanes. Each person's agents appear as branches of their lane.
- **v3:** the first Agent Commons for one team: register, share, attribute, reuse.
- The Guide starts simple: it places people in the graph through conversation.
- **Evidence target:** one real team uses it every week and stops asking for status in Slack.

### 2–3 years: the company's nervous system
- Graph across a whole company: customers, projects, departments.
- Value Ledger connected to time and financial systems.
- Agent Commons at department and company scope, with ROI ranking.
- Weekly reallocation briefs; customer updates as a standard workflow.

### 5 years: the self-improving organization
- Every project feeds back into the graph; planning accuracy improves every quarter.
- Small teams with large agent fleets run work that used to need whole departments.
- The Guide is how people join, navigate and contribute to the company.

### 10 years: context has no passport
- A 30-person company anywhere in the world (Lima, Bogotá, Nairobi) coordinates like a multinational.
- Careers are built on visible, attributed value, not proximity to headquarters.
- Companies compete on how fast they learn and reallocate, and their Company Graph is their institutional memory.

---

## 8. What has to be true (the Council's challenges)

- **Thiel:** "An agent that knows the org chart" is where the whole market is going. The secret has to be the **work → value link** and the **human + agent graph**, not company search.
- **Griffin:** Attributing value to work is the hardest measurement in business. If the numbers are guesses, this becomes a beautiful dashboard nobody trusts. Every claim needs a number that can be checked.
- **Griffin:** If updating takes more effort than a Slack message, nobody will use it. Most of each update has to be inferred.
- **Dario:** The same system could become a perfect surveillance machine. The constitution in section 5 is not optional.
- **Dario:** Agent reuse means agents acting with other people's permissions. Provenance and access control have to be solid before anything gets shared.
- **All:** None of this matters until one real team uses it every week.

---

## 9. How we'll know it works

| Stage | Signal |
|---|---|
| v1 demo | A teammate understands the project's state in under a minute without asking anyone |
| Team adoption | Weekly use by a whole team for a month; status requests in Slack drop |
| Lead value | Customer updates sent before the customer asks; delays communicated earlier |
| Agent Commons | Agents reused across people; time saved per reuse |
| Company value | Reallocation decisions made from the graph; value per project measured, not guessed |

---

## 10. How it gets built (the agentic engineering practice)

This product is also Andrei's training ground for agentic engineering combined with the FDE approach:

- Built end to end by a **coordinated team of agents**, with specs, evals, security review, governance and a cost ledger from the first commit.
- The agents building it become the first **agent lanes** on its own graph in v2: the product is used by the team building it.
- Every build round is measured (cost, time, human interventions, defects) and becomes public proof of work.

---

## 11. Decisions so far

- **Main users:** the company as a whole, through permissioned views for the individual, lead, management and CEO. v1 starts with the individual FDE and the project lead.
- **Framing:** organization and coordination, not monitoring.
- **Approach:** build a real product first, then demo it, then convince people. No paper prototype.
- **v1 = people; v2 = agents as lanes.** The data model treats every lane as an "actor" from day one.
- **Fully outside Fourth Age** until a demo earns approval. Demo data is fictional; no client data, no real colleague or project names.

## 12. Open questions

1. Product name.
2. Deadline for the v1 demo, weekly hours and monthly budget (tokens, hosting).
3. Stack for v1.
4. Fourth Age IP and side-project terms, to confirm before showing it at work.
5. Which value metric the Value Ledger trusts first (delivery dates? hours? revenue?).
