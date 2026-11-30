---
name: tac-shoura
description: Request independent Shoura review without opening a formal workflow or implementing changes.
---

# Shoura consultation

Resolve `agents/<role>.md` from the installed TAC plugin root, not the target repository. The plugin root is two parent directories above the directory containing this `SKILL.md`. Dispatch separate Antigravity subagents with these bundled role prompts: `architecture-reviewer`, `code-quality-reviewer`, `security-reviewer`, and `feasibility-reviewer`.

Keep the review in memory. Include the proposal and relevant context in each task; collect findings in each response. Return independent findings, decisions, and blockers. Do not create records or project files, tally, change workflow state, call Congress or The Authority, or implement changes. Do not pause because records are unavailable. If Antigravity subagents are unavailable, report that limitation without simulating roles.
