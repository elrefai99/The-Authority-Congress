---
name: tac-congress
description: Request independent Congress analysis without opening a formal workflow or implementing changes.
---

# Congress consultation

Resolve `agents/<role>.md` from the installed TAC plugin root, not the target repository. Dispatch separate native subagents with these bundled role prompts: `product-analyst`, `software-architect`, `senior-engineer`, `security-reliability`, and `devils-advocate`.

The plugin root is two parent directories above the directory containing this installed `SKILL.md`.

Return each role's independent opinion, then summarize agreements, disagreements, risks, and recommendations. Do not create records, vote, tally, change workflow state, call Shoura or The Authority, or implement changes. If native subagents are unavailable, report that limitation without simulating roles.
