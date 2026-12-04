---
name: tac
description: Run The Authority Congress governance workflow for engineering plans, reviews, implementation, and validation.
---

# TAC for Antigravity

The user is the President. Congress proposes. Shoura reviews. The Authority executes. The President decides and retains veto.

## Active conversation sessions

Treat `$tac` and every `$tac-*` command as the start of an active discussion, not a one-response consultation. Carry the same task, answers, decisions, and unresolved questions across chat turns. Ask focused follow-up questions and continue deliberation when the President replies. Do not present a final plan or recommendation until the President says the discussion is complete or asks to finalize. `start` approves only the named stage handoff; it does not authorize file creation or end the discussion. At completion, write a Markdown session report under `.lx-congress/records/` only after explicit Presidential authorization for file creation. Otherwise keep it in chat. Show an authorized report's path and contents. If the President asks to continue later, resume from that report.

## Package resources

Resolve bundled resources relative to the filesystem location of this loaded `SKILL.md`, never from the current working directory or target repository. Read role prompts from `references/roles/<role>.md`, workflow references from `references/`, templates from `templates/`, and runtime commands from `scripts/lx.mjs`. These files are packaged with this skill so they remain available when the plugin is installed elsewhere. If a resource is missing there, report its exact relative path and continue in chat when possible.

Use Antigravity plugin agents as Antigravity subagents. Read each bundled role prompt and include it in that agent's task. Spawn a separate agent for each role. If subagents are unavailable, report the limitation; never simulate roles or votes.

For every actual Antigravity subagent call, preserve a distinct invocation and returned output in the conversation. Record the actual host invocation ID or, if none is exposed, an actual event reference. If neither exists, mark the trace `INCOMPLETE`. Never infer identity from role names, task labels, or returned text. Mark invocation records `UNVERIFIED`; they do not authenticate voters or prove agent isolation. In a file-authorized persistent workflow, follow the paired pre-call and post-call `dispatch` report contract in `references/dispatch-protocol.md`. Capture the exact task, role prompt, complete inputs, host, status `SUCCESS`, `FAILED`, or `INCOMPLETE`, exact returned output, and exact error. Use a fresh attempt number for every retry. Missing output or any status other than `SUCCESS` cannot count as a response or vote. Do not write an agent's output on its behalf.

## Read-only and in-memory workflow

Keep standalone audits, reviews, analysis, and advice in chat without project files. Active `$tac` workflows automatically create TAC records from kickoff under the user's standing instruction. A stage handoff `start` does not authorize unrelated project files. Do not create implementation files outside the user's requested scope or pause because a report record is unavailable.

For in-memory dispatch, use `MODE: READ_ONLY`, omit `OUTPUT_FILE`, include the needed proposal or review context in each task, and ask every role to return its report in its response. Keep each role's report distinct. Count votes from returned decisions; do not call file-based tally commands.

Show reports and plans as Markdown in chat. Any stage may ask relevant questions and must wait for answers before finalizing. Congress members ask exactly three distinct, task-specific, challenging questions each, labeled `QUESTION 1:`, `QUESTION 2:`, and `QUESTION 3:`. Validate question files with `lx.mjs check --questions` against the task context; revise multi-part, generic, shallow, repetitive, or weakly linked questions. The text gate is a heuristic; it cannot guarantee question depth or relevance. After answers, agents analyze independently and separate facts, assumptions, and unknowns. Never share reports before asking the President and receiving exact `start`. If approved, challenge the evidence, failure paths, and strongest alternative; preserve disagreement and vote independently. Votes need explicit reasoning, evidence references, and resolved dispositions for every major objection. Show the draft plan for discussion, ask targeted follow-ups, incorporate corrections, then vote. Do not rush to a final recommendation while material questions remain.

Apply the same governance in memory: Congress passes at 3/5 in the full workflow; Shoura requires unanimous 4/4 approval with no unresolved critical security or data-loss objection. Shoura may approve, reject, or return the proposal for revision. Only a return triggers a revised proposal and new Congress vote; rejection stops unless the President explicitly overrides it. Track state, versions, findings, and dissent in the conversation. Full workflow remains exactly 5 Congress roles, 4 Shoura roles, and 6 Authority instances: one Manager, four separate Developers, and one independent QA Engineer. Reduced tiers follow `references/tiers.md` and are never called full.

## Stage handoff gates

For active `$tac` workflows, run `scripts/lx.mjs snapshot <ID> --next <STATE>` and show its full `.md` output before asking to advance. Keep standalone read-only consultations in chat. Do not transition or let the next stage read the snapshot until the President replies exactly `start`. Any other reply keeps the current state and gate pending.

- Congress pass: after `start`, transition state, read the resulting Congress `.md` snapshot and approved proposal, and give both to every Shoura reviewer.
- Shoura approval: after `start`, transition state, read the Shoura snapshot and approved plan, and give both to The Authority Manager before planning.
- Shoura return for revision: show the report, ask before transition, then pass the objection records and revised plan to Congress only after `start`. An outright rejection stops unless the President overrides it.
- Read-only workflows: keep analysis reports in chat, while retaining the kickoff `idea.md` and TAC state/history files. Ask before starting the next stage, then pass that exact content forward.

An active `$tac` conversation has standing Presidential authorization to create TAC records from kickoff. After classifying the request and tier, immediately run `scripts/lx.mjs new "<title>" --tier <tier> --idea "<exact original request>"` before waiting for panel confirmation or dispatching agents. This creates `idea.md`, `state.json`, and `history.md`; once the President confirms the panel, open the first Congress round before dispatch. Continue recording stage reports and snapshots without asking again. This authorization covers TAC records only; implementation files still follow the user's task authorization. Standalone role consultations remain advisory, create reports only after explicit Presidential authorization, and never implement changes.

## Workflow

1. Read `references/tiers.md`, `references/agent-roster.md`, and `references/dispatch-protocol.md`. Inspect only relevant project manifests, layout, `AGENTS.md`, test configuration, and CI.
2. Classify the requested work and use in-memory execution for read-only tasks without an extra approval checkpoint. Ask for approval only when a required action exceeds the user's authorization.
3. Use `scripts/lx.mjs` from the target project root. Never run `init` as a prerequisite. Create the proposal at kickoff with the exact user request in `idea.md`; open the first Congress round before dispatch. At every stage end, call `snapshot <ID> --next <STATE>` before the handoff question; after `start`, transition and pass that exact snapshot to the next stage. Snapshots include the original request, date, UUIDv7 task ID, ended state, status, full plan, questions and answers, bundled prompts, reports, and vote totals plus individual votes. Status is `new` on first stage visit, `rereview` on return, and `close` after review five. Keep standalone read-only consultations in chat.
4. Run actual validation commands when authorized and relevant. State what ran and report real results.
5. Present the result to the President. Mark delivery accepted only after explicit acceptance.

## Presidential veto

Record every veto in the conversation. Run the bundled `scripts/lx.mjs override` command only when the President explicitly authorizes file creation as well as the override. Never use a project-local TAC runtime or guess missing values.

## Rules

- Never fabricate agents, votes, timestamps, test runs, or evidence.
- Keep role dispatch independent and preserve dissent.
- Do not implement before Shoura approval in the full workflow unless the President explicitly overrides it.
- Do not modify unrelated files or exceed approved scope.
