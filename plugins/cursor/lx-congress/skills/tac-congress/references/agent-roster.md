# LX Congress — Canonical Agent Roster

Simple uses three Congress agents, two Shoura agents, and one Developer. Medium uses four Congress agents, three Shoura agents, and two Developers. Full uses all listed roles and **15 subagent instances across three sequential stages**.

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
2. `lx-developer-1` — Developer 1, exclusive assigned files
3. `lx-developer-2` — Developer 2, exclusive assigned files
4. `lx-developer-3` — Developer 3, exclusive assigned files
5. `lx-developer-4` — Developer 4, exclusive assigned files
6. `lx-qa-engineer` — independent QA Engineer

Full tier Developers are four separately spawned subagent instances, not one agent counted four times. The Manager assigns the number of non-overlapping workstreams set by the tier. If safe workstreams cannot be formed within approved scope, stop and ask the President; never invent work or create overlapping file ownership.

## Totals and concurrency
- Congress: 5
- Shoura: 4
- The Authority: 6
- **Total: 15 subagent instances across the full workflow**
- **Peak concurrency: 6** (the Authority stage); the three councils run sequentially.
- There are 15 distinct role definitions, including four separately named Developer roles.

The `simple` and `medium` tiers use the first configured roles in `governance.json` and the configured number of Developers. Full uses all listed roles.
