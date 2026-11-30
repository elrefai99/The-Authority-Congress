---
name: tac
description: TAC governance workflow for coding tasks. Use for planning, review, implementation, and QA.
argument-hint: "[idea | status [ID] | resume ID | override ID]"
disable-model-invocation: true
---

# TAC for Claude Code

The user is the President. Congress proposes, Shoura reviews, The Authority executes, and the President decides and retains veto.

## Active conversation sessions

Treat every TAC command as an active discussion across chat turns, not a one-response answer. Carry forward the task, answers, decisions, reports, and unresolved questions. Ask focused follow-ups and continue until the President asks to finalize. `start` approves only the stage handoff; it does not end the discussion. At completion, create one Markdown session report under `.lx-congress/records/` with the original request, questions and answers, role reports, discussion, votes where applicable, and final recommendation. Show its path and full contents. Resume later from that report when asked.

## Package resources

Use `${CLAUDE_PLUGIN_ROOT}` for all role prompts, references, templates, and runtime files. Never look for TAC resources in the target project. Spawn only bundled `lx-congress:lx-<role>` agents through Claude's Agent tool. Spawn separate agents for every role; never simulate roles or votes.

## Discussion and governance

Keep discussion and role reports in chat until the President asks to finalize. At finalization, write one Markdown report; do not edit implementation files unless separately authorized. Any stage may ask questions and must wait for answers before finalizing. Each Congress member asks two distinct questions about assumptions, constraints, success measures, edge cases, and failure costs; show all ten and wait for answers. Agents analyze independently, separate facts from assumptions, test alternatives and failure paths, and state what evidence could change their view. Never share reports before asking the President and receiving exact `start`. If approved, challenge evidence and alternatives without forcing agreement. Discuss the draft with the President, resolve material questions, then vote separately. Congress passes at 3/5; Shoura at 3/4 with no critical security or data-loss blocker.

## Persistent workflows

Only stage snapshots, supporting records, and final session reports may be written. Never require `init`. Before each dispatch, save the exact prompt, role prompt, and input contents with `report --kind dispatch`. Run `snapshot <ID> --next <STATE>` at every stage end before asking to advance; later transition reuses that snapshot. Include date, UUIDv7 task ID, plan, dispatch context, reports, questions and answers, and individual votes plus totals. Show the complete snapshot in chat. Status is `new` on first stage visit, `rereview` on return, and `close` after review five.

## Stage gates

At every full workflow stage end, run `scripts/lx.mjs snapshot <ID> --next <STATE>` and show its full `.md` output before asking to advance. Do not transition or let the next stage read the snapshot until the President replies exactly `start`. Any other reply keeps the current state and gate pending.

- Congress pass: after `start`, transition state, read the resulting Congress snapshot and approved plan; pass both to every Shoura reviewer.
- Shoura approval: after `start`, transition state, read the Shoura snapshot and approved plan; pass both to the Authority Manager before execution planning.
- Shoura rejection or revision: show its snapshot and wait for `start` before Congress reviews the revised plan.
- Advisory commands keep discussion in chat until finalization, then save one final Markdown report.

## Governance

The full workflow uses 5 Congress roles, 4 Shoura roles, and 6 Authority instances: one Manager, four separate Developers, and one independent QA Engineer. Congress rejection returns to the President. Shoura rejection or revision returns to Congress for a new plan version and vote. The Authority Manager plans ordered steps, dependencies, ownership, deliverables, acceptance criteria, and QA before developers start. QA reports real test evidence. Only the President can accept delivery or explicitly veto a decision.

For a full workflow, wait for Congress and Shoura approvals before implementation unless the President explicitly overrides. Preserve dissent and never fabricate agents, votes, timestamps, or test results.
