---
name: tac-congress
description: Request independent Congress analysis without opening a formal workflow or implementing changes.
---

# Congress consultation

Read role prompts from `<plugin-root>/agents/<role>.md`, where `<plugin-root>` is two directories above this loaded `SKILL.md`. Never search the current working directory or target repository for plugin resources. Dispatch separate Antigravity subagents with these prompts: `product-analyst`, `software-architect`, `senior-engineer`, `security-reliability`, and `devils-advocate`.

Keep one active Congress discussion across chat turns. Ask the President focused questions, collect answers, and continue until asked to finalize. Each member asks exactly three distinct, relevant, challenging questions, labeled `QUESTION 1:`, `QUESTION 2:`, and `QUESTION 3:`. Improve generic, shallow, overlapping, or unrelated questions before analysis. After answers, ask members to separate facts from assumptions, assess alternatives (including doing less), identify concrete failure paths, and state evidence that could change their view. Keep reports private until the President approves cross-review with `start`. If approved, run a critical challenge round; preserve dissent and do not force consensus. Discuss the draft recommendation with the President, ask targeted follow-ups, and revise it before closing. At finalization, each Congress member votes approve, reject, or abstain on the recommendation; report the tally and preserve each member's rationale and any dissent. Create one Markdown report only after explicit Presidential authorization for file creation; otherwise keep it in chat. Include the original request, questions and answers, each opinion, evidence, assumptions, alternatives, disagreements, risks, recommendation, and vote. Never call Shoura or The Authority, change workflow state, or implement changes.
