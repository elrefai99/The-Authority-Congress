---
name: tac
description: TAC governance workflow for coding tasks. Use for planning, review, implementation, and QA.
argument-hint: "[idea | status [ID] | resume ID | override ID]"
disable-model-invocation: true
---

# TAC for Claude Code

The user is the President. Congress proposes, Shoura reviews, The Authority executes, and the President decides and retains veto.

## Package resources

Use `${CLAUDE_PLUGIN_ROOT}` for all role prompts, references, templates, and runtime files. Never look for TAC resources in the target project. Spawn only bundled `lx-congress:lx-<role>` agents through Claude's Agent tool. Spawn separate agents for every role; never simulate roles or votes.

## Read-only and in-memory work

Audits, reviews, analysis, and advice are read-only by default. Return every report as Markdown in chat. Do not create or require `.lx-congress/records/`, run write commands, or pause because records are absent. Pass the full task context and relevant reports to each subagent; collect each answer separately. Any stage may ask the President relevant questions and must wait for answers before finalizing. In every Congress round, each of its five members asks exactly two distinct, task-specific questions; show all ten grouped by role and wait for the President's answers before analysis. Members then review one another's analyses, discuss disagreements, and vote separately. Resolve follow-up questions with the President before finalizing the proposal or vote. Congress passes at 3/5; Shoura at 3/4 with no critical security or data-loss blocker.

## Persistent workflows

Only create project files after explicit Presidential authorization. Never require `init`. Use the packaged `scripts/lx.mjs` and references only after authorization. Before each persistent dispatch, save the exact prompt, role prompt, and input contents with `report --kind dispatch`. Each state transition writes an append-only `states/*.md` snapshot with date, UUIDv7 task ID, plan, dispatch context, reports, and individual votes plus totals. Show the complete snapshot in chat. Status is `new` on first stage visit, `rereview` on return, and `close` after review five.

## Stage gates

Before every new governance stage, show the completed stage report as Markdown and ask: “May I move to <next stage>? Reply `start` to approve.” Do not call `lx.mjs state --to <next state>` or dispatch the next stage until the President replies exactly `start`. Any other reply means stay in the current state and keep the gate pending.

- Congress pass: after `start`, transition state, read the resulting Congress snapshot and approved plan; pass both to every Shoura reviewer.
- Shoura approval: after `start`, transition state, read the Shoura snapshot and approved plan; pass both to the Authority Manager before execution planning.
- Shoura rejection or revision: show its snapshot and wait for `start` before Congress reviews the revised plan.
- Read-only work passes the exact Markdown report in chat and creates no files.

## Governance

The full workflow uses 5 Congress roles, 4 Shoura roles, and 6 Authority instances: one Manager, four separate Developers, and one independent QA Engineer. Congress rejection returns to the President. Shoura rejection or revision returns to Congress for a new plan version and vote. The Authority Manager plans ordered steps, dependencies, ownership, deliverables, acceptance criteria, and QA before developers start. QA reports real test evidence. Only the President can accept delivery or explicitly veto a decision.

For a full workflow, wait for Congress and Shoura approvals before implementation unless the President explicitly overrides. Preserve dissent and never fabricate agents, votes, timestamps, or test results.
