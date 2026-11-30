---
name: tac-congress
description: Request independent Congress analysis without opening a formal workflow or implementing changes.
---

# Congress consultation

Resolve `agents/<role>.md` from the installed TAC plugin root, not the target repository. The plugin root is two parent directories above the directory containing this `SKILL.md`. Dispatch separate Antigravity subagents with these bundled role prompts: `product-analyst`, `software-architect`, `senior-engineer`, `security-reliability`, and `devils-advocate`.

Keep one active Congress discussion across chat turns. Ask the President focused questions, collect answers, and continue the discussion until the President asks to finalize. Each of five members asks two task-specific questions; show them and wait for answers before analysis. Keep role reports private from other agents until the President approves cross-review with `start`. Members may give independent opinions, but do not run a formal vote. At finalization, create one Markdown consultation report in `.lx-congress/records/` with the original request, questions and answers, each opinion, agreements, disagreements, risks, and recommendations; show its path and full contents. Never call Shoura or The Authority, change workflow state, or implement changes.
