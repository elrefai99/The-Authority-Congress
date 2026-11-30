---
name: tac-shoura
description: Request independent Shoura review without opening a formal workflow or implementing changes.
---

# Shoura consultation

Resolve `agents/<role>.md` from the installed TAC plugin root, not the target repository. Dispatch separate native subagents with these bundled role prompts: `architecture-reviewer`, `code-quality-reviewer`, `security-reviewer`, and `feasibility-reviewer`.

The plugin root is two parent directories above the directory containing this installed `SKILL.md`.

Return each reviewer's independent findings and blockers. Do not create records, vote, tally, change workflow state, call Congress or The Authority, or implement changes. If native subagents are unavailable, report that limitation without simulating roles.
