---
name: run
description: TAC governance workflow for coding tasks. Use for planning, review, implementation, and QA.
argument-hint: "[idea | status [ID] | resume ID | override ID]"
disable-model-invocation: true
---

# TAC for Claude Code

The user is the President. Congress proposes, Shoura reviews, The Authority executes, and the President decides and retains veto.

## Package resources

Use `${CLAUDE_PLUGIN_ROOT}` for all role prompts, references, templates, and runtime files. Never look for TAC resources in the target project. Spawn only bundled `lx-congress:lx-<role>` agents through Claude's Agent tool. Spawn separate agents for every role; never simulate roles or votes.

## Read-only and in-memory work

Standalone audits, reviews, analysis, and advice stay read-only in chat. Stage-based TAC workflows create one `.md` snapshot at every stage end, as the President authorized, plus the supporting state and report files needed to build it. Do not create unrelated project files. Any stage may ask questions and must wait for answers before finalizing. In every Congress round, each of its five members asks exactly two distinct, task-specific questions; show all ten grouped by role and wait for answers before analysis. Never share an agent's report with another before asking the President and receiving exact `start`. If denied, skip cross-review. Ask before sharing developer reports for integration or QA too. Members vote separately. Congress passes at 3/5; Shoura at 3/4 with no critical security or data-loss blocker.

## Persistent workflows

Only stage snapshots and supporting records for an explicitly authorized full TAC workflow may be written. Never require `init`. Before each dispatch, save the exact prompt, role prompt, and input contents with `report --kind dispatch`. Run `snapshot <ID> --next <STATE>` at every stage end before asking to advance; later transition reuses that snapshot. Include date, UUIDv7 task ID, plan, dispatch context, reports, questions and answers, and individual votes plus totals. Show the complete snapshot in chat. Status is `new` on first stage visit, `rereview` on return, and `close` after review five.

## Stage gates

At every full workflow stage end, run `scripts/lx.mjs snapshot <ID> --next <STATE>` and show its full `.md` output before asking to advance. Do not transition or let the next stage read the snapshot until the President replies exactly `start`. Any other reply keeps the current state and gate pending.

- Congress pass: after `start`, transition state, read the resulting Congress snapshot and approved plan; pass both to every Shoura reviewer.
- Shoura approval: after `start`, transition state, read the Shoura snapshot and approved plan; pass both to the Authority Manager before execution planning.
- Shoura rejection or revision: show its snapshot and wait for `start` before Congress reviews the revised plan.
- Read-only work passes the exact Markdown report in chat and creates no files.

## Governance

The full workflow uses 5 Congress roles, 4 Shoura roles, and 6 Authority instances: one Manager, four separate Developers, and one independent QA Engineer. Congress rejection returns to the President. Shoura rejection or revision returns to Congress for a new plan version and vote. The Authority Manager plans ordered steps, dependencies, ownership, deliverables, acceptance criteria, and QA before developers start. QA reports real test evidence. Only the President can accept delivery or explicitly veto a decision.

For a full workflow, wait for Congress and Shoura approvals before implementation unless the President explicitly overrides. Preserve dissent and never fabricate agents, votes, timestamps, or test results.
