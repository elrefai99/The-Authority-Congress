---
name: tac-shoura
description: Request independent Shoura review without opening a formal workflow or implementing changes.
---

# Shoura consultation

Read role prompts from `<plugin-root>/agents/<role>.md`, where `<plugin-root>` is two directories above this loaded `SKILL.md`. Never search the current working directory or target repository for plugin resources. Dispatch separate Antigravity subagents with these prompts: `architecture-reviewer`, `code-quality-reviewer`, `security-reviewer`, and `feasibility-reviewer`.

Keep one active Shoura discussion across chat turns. Ask focused questions and wait for answers. Reviewers assess evidence, assumptions, alternatives, threat paths, operational failure, and reversibility independently. Keep reports private until the President approves sharing with `start`. Then challenge the architecture and security reasoning; retain unresolved dissent and blockers. Discuss findings with the President and revise the review before finalizing. At finalization, each reviewer votes approve, reject, or abstain on the proposal; report the tally and preserve each reviewer's rationale and any dissent. Create one Markdown report only after explicit Presidential authorization for file creation; otherwise keep it in chat. Include the proposal, questions and answers, evidence, each review, alternatives, blockers, dissent, outcome, and vote. Do not change workflow state, call Congress or The Authority, or implement changes.
