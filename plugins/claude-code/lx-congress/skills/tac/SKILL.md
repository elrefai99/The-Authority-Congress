---
name: tac
description: TAC governance workflow for coding tasks. Use for planning, review, implementation, and QA.
argument-hint: "[idea | status [ID] | resume ID | override ID]"
disable-model-invocation: true
---

# TAC for Claude Code

The user is the President. Congress proposes, Shoura reviews, The Authority executes, and the President decides and retains veto.

## Active conversation sessions

Treat every TAC command as an active discussion across chat turns, not a one-response answer. Carry forward the task, answers, decisions, reports, and unresolved questions. Ask focused follow-ups and continue until the President asks to finalize. `start` approves only the stage handoff; it does not authorize file creation or end the discussion. At completion, create a Markdown session report under `.lx-congress/records/` only after explicit Presidential authorization for file creation. Otherwise keep it in chat. Include the original request, questions and answers, role reports, discussion, votes where applicable, and final recommendation. Resume later from an authorized report when asked.

## Package resources

Use `${CLAUDE_PLUGIN_ROOT}` for all role prompts, references, templates, and runtime files. Never look for TAC resources in the target project. Spawn only bundled `lx-congress:lx-<role>` agents through Claude's Agent tool. Spawn separate agents for every role; never simulate roles or votes.

## Discussion and governance

Keep discussion and role reports in chat until the President asks to finalize. At finalization, write a Markdown report only after explicit Presidential authorization for file creation; do not edit implementation files unless separately authorized. Any stage may ask questions and must wait for answers before finalizing. Each Congress member asks exactly three distinct, task-specific, challenging questions, labeled `QUESTION 1:`, `QUESTION 2:`, and `QUESTION 3:`. Validate with `lx.mjs check --questions` against task context; revise multi-part, generic, shallow, repetitive, or weakly linked questions. The text gate is a heuristic; it cannot guarantee question depth or relevance. Show all fifteen and wait for answers. Agents analyze independently, separate facts from assumptions, test alternatives and failure paths, and state what evidence could change their view. Never share reports before asking the President and receiving exact `start`. If approved, challenge evidence and alternatives without forcing agreement. Discuss the draft with the President, resolve material questions, then vote separately. Votes need structured reasoning, evidence references, and recorded objection dispositions. Congress passes at its trusted threshold; Shoura independently approves, rejects, or returns the proposal for revision. Only a return reopens Congress; rejection stops unless the President overrides it.

## Persistent workflows

After explicit file authorization, stage snapshots, supporting records, and final session reports may be written. Without it, keep the workflow in chat and do not run file-writing commands. Never require `init`. Before each authorized persistent dispatch, save the exact prompt, role prompt, and input contents with `report --kind dispatch`. Run `snapshot <ID> --next <STATE>` at every authorized persistent stage end before asking to advance; later transition reuses that snapshot. Include date, UUIDv7 task ID, plan, dispatch context, reports, questions and answers, and individual votes plus totals. Show the complete snapshot in chat. Status is `new` on first stage visit, `rereview` on return, and `close` after review five.

For every actual bundled Agent tool invocation in a persistent workflow, write a paired result report after it returns. Use pre-call stage `<stage>-attempt-<NN>` and result stage `<stage>-result-attempt-<NN>`, with the same round and one role; use a fresh `NN` for every retry. The result command is `lx.mjs report <ID> --kind dispatch --stage <stage>-result-attempt-<NN> --round <round> --agents <role> --refs <pre-call-report> --body-file <file|->`. Record Claude Code as host, actual Agent invocation ID or `UNAVAILABLE`, an actual event reference if no ID is exposed, `SUCCESS`, `FAILED`, or `INCOMPLETE`, output reference, exact returned output, and exact error. If neither invocation ID nor event reference is exposed, record `INCOMPLETE`; do not invent one. Missing output or any status other than `SUCCESS` cannot count as a response or vote. Never write a substitute for an agent's output. Mark both reports `UNVERIFIED`; they are trace metadata, not authenticated identity, ballots, or proof of isolation.

## Stage gates

For file-authorized full workflows, run `scripts/lx.mjs snapshot <ID> --next <STATE>` and show its full `.md` output before asking to advance. Without file authorization, keep the snapshot in chat and do not run the write command. Do not transition or let the next stage read the snapshot until the President replies exactly `start`. Any other reply keeps the current state and gate pending.

- Congress pass: after `start`, transition state, read the resulting Congress snapshot and approved plan; pass both to every Shoura reviewer.
- Shoura approval: after `start`, transition state, read the Shoura snapshot and approved plan; pass both to the Authority Manager before execution planning.
- Shoura return for revision: show its snapshot and wait for `start` before Congress reviews the revised plan. An outright rejection stops unless the President overrides it.
- Advisory commands keep discussion in chat until finalization. Save a Markdown report only after explicit Presidential authorization for file creation.

## Governance

The full workflow uses 5 Congress roles, 4 Shoura roles, and 6 Authority instances: one Manager, four separate Developers, and one independent QA Engineer. Congress rejection returns to the President. Shoura may approve, reject, or return for revision; only a return sends a new version to Congress. The Authority Manager plans ordered steps, dependencies, ownership, deliverables, acceptance criteria, and QA before developers start. QA reports runtime-captured test evidence. Only the President can accept delivery or explicitly veto a decision.

For a full workflow, wait for Congress and Shoura approvals before implementation unless the President explicitly overrides. Preserve dissent and never fabricate agents, votes, timestamps, or test results.
