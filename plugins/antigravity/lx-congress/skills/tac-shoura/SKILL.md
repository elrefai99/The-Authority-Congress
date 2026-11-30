---
name: tac-shoura
description: Request independent Shoura review without opening a formal workflow or implementing changes.
---

# Shoura consultation

Resolve `agents/<role>.md` from the installed TAC plugin root, not the target repository. The plugin root is two parent directories above the directory containing this `SKILL.md`. Dispatch separate Antigravity subagents with these bundled role prompts: `architecture-reviewer`, `code-quality-reviewer`, `security-reviewer`, and `feasibility-reviewer`.

Keep one active Shoura discussion across chat turns. Ask the President focused questions, collect answers, and continue until the President asks to finalize. Keep each reviewer's report private from other reviewers until the President approves sharing with `start`. Return independent findings, decisions, and blockers. At finalization, create one Markdown review report in `.lx-congress/records/` with the proposal, questions and answers, each review, blockers, and outcome; show its path and full contents. Do not tally, change workflow state, call Congress or The Authority, or implement changes.
