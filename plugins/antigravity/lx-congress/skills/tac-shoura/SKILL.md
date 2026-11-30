---
name: tac-shoura
description: Request independent Shoura review without opening a formal workflow or implementing changes.
---

# Shoura consultation

Resolve `agents/<role>.md` from the installed TAC plugin root, not the target repository. The plugin root is two parent directories above the directory containing this `SKILL.md`. Dispatch separate Antigravity subagents with these bundled role prompts: `architecture-reviewer`, `code-quality-reviewer`, `security-reviewer`, and `feasibility-reviewer`.

Keep one active Shoura discussion across chat turns. Ask focused questions and wait for answers. Reviewers assess evidence, assumptions, alternatives, threat paths, operational failure, and reversibility independently. Keep reports private until the President approves sharing with `start`. Then challenge the architecture and security reasoning; retain unresolved dissent and blockers. Discuss findings with the President and revise the review before finalizing. At finalization, create one Markdown report only after explicit Presidential authorization for file creation; otherwise keep it in chat. Include the proposal, questions and answers, evidence, each review, alternatives, blockers, dissent, and outcome. Do not tally, change workflow state, call Congress or The Authority, or implement changes.
