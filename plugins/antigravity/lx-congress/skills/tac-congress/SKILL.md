---
name: tac-congress
description: Request independent Congress analysis without opening a formal workflow or implementing changes.
---

# Congress consultation

Resolve `agents/<role>.md` from the installed TAC plugin root, not the target repository. The plugin root is two parent directories above the directory containing this `SKILL.md`. Dispatch separate Antigravity subagents with these bundled role prompts: `product-analyst`, `software-architect`, `senior-engineer`, `security-reliability`, and `devils-advocate`.

Keep one active Congress discussion across chat turns. Ask the President focused questions, collect answers, and continue until asked to finalize. Each member asks two distinct questions that probe assumptions, constraints, success measures, edge cases, and consequences of failure. After answers, ask members to separate facts from assumptions, assess alternatives (including doing less), identify concrete failure paths, and state evidence that could change their view. Keep reports private until the President approves cross-review with `start`. If approved, run a critical challenge round; preserve dissent and do not force consensus. Discuss the draft recommendation with the President, ask targeted follow-ups, and revise it before closing. Do not run a formal vote. At finalization, create one Markdown report with the original request, questions and answers, each opinion, evidence, assumptions, alternatives, disagreements, risks, and recommendation; show its path and contents. Never call Shoura or The Authority, change workflow state, or implement changes.
