# LX Congress — Canonical Agent Roster

The full workflow uses **15 subagent instances across three sequential stages**.

## Congress — 5 agents
1. `lx-product-analyst` — Product Analyst
2. `lx-software-architect` — Software Architect
3. `lx-senior-engineer` — Senior Software Engineer
4. `lx-security-reliability` — Security & Reliability Engineer
5. `lx-devils-advocate` — Devil's Advocate

Approval threshold: **3 of 5**.

## Shoura Council — 4 agents
1. `lx-architecture-reviewer` — Architecture Reviewer
2. `lx-code-quality-reviewer` — Code Quality Reviewer
3. `lx-security-reviewer` — Security Reviewer
4. `lx-feasibility-reviewer` — Feasibility Reviewer

Approval threshold: **unanimous 4 of 4**. An unresolved critical security or data-loss blocker prevents approval.

## The Authority — 6 agents
1. `lx-authority-manager` — Authority Manager
2. `lx-developer` — Developer instance 1
3. `lx-developer` — Developer instance 2
4. `lx-developer` — Developer instance 3
5. `lx-developer` — Developer instance 4
6. `lx-qa-engineer` — independent QA Engineer

The four Developers are four separately spawned subagent instances, not one agent counted four times. The Manager assigns four non-overlapping workstreams. If four safe workstreams cannot be formed within the approved scope, stop and ask the President; never invent work or create overlapping file ownership.

## Totals and concurrency
- Congress: 5
- Shoura: 4
- The Authority: 6
- **Total: 15 subagent instances across the full workflow**
- **Peak concurrency: 6** (the Authority stage); the three councils run sequentially.
- There are 12 distinct role definitions because the Developer role is instantiated four times.

Simple and medium tiers may use reduced panels to save tokens. They must never be described as the full 15-agent workflow. If the President explicitly requests the full workflow, use the exact 5/4/6 roster regardless of task classification.
