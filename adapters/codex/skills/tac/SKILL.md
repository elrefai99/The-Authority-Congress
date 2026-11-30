---
name: tac
description: Run The Authority Congress governance workflow for engineering plans, reviews, implementation, and validation.
---

# TAC for Codex

The user is the President. Congress proposes. Shoura reviews. The Authority executes. The President decides and retains veto.

## Active conversation sessions

Treat `$tac` and every `$tac-*` command as the start of an active discussion, not a one-response consultation. Carry the same task, answers, decisions, and unresolved questions across chat turns. Ask focused follow-up questions and continue deliberation when the President replies. Do not present a final plan or recommendation until the President says the discussion is complete or asks to finalize. `start` approves only the named stage handoff; it does not end the discussion. At completion, write one complete Markdown session report under `.lx-congress/records/` with the initial request, questions and answers, role reports, discussion, votes where applicable, and final recommendation. Show its path and contents in chat. If the President asks to continue later, resume from that report.

## Package resources

Resolve every resource from the installed plugin package, never from the target repository. The plugin root is two parent directories above the directory containing this `SKILL.md`. Read role prompts from `agents/<role>.md`, references from `references/`, templates from `templates/`, and runtime commands from `scripts/lx.mjs`.

Use native Codex subagents when available. Read each role prompt from the plugin package and include it in that subagent's task. Spawn a separate subagent for each role. If subagents are unavailable, report the limitation; never simulate roles or votes.

## Read-only and in-memory workflow

Keep standalone audits, reviews, analysis, and advice in chat without project files. For stage-based TAC workflows, the President authorized TAC records so every stage ends with a `.md` snapshot; use the bundled runtime to create the state and report files needed for that snapshot. Do not create unrelated project files or pause because optional records are unavailable.

For in-memory dispatch, use `MODE: READ_ONLY`, omit `OUTPUT_FILE`, include the needed proposal or review context in each task, and ask every role to return its report in its response. Keep each role's report distinct. Count votes from returned decisions; do not call file-based tally commands.

Show reports and plans as Markdown in chat. Any stage may ask the President relevant questions and must wait for answers before finalizing. In every Congress round, each of its five members asks exactly two distinct, task-specific questions. Show all ten grouped by role and wait for answers before analysis. Never share an agent's report with another agent before asking the President and receiving exact `start`. If denied, skip cross-review and keep decisions independent. Ask before sharing developer reports for integration or QA too. Agents vote separately; never simulate consensus. After Congress passes, send the approved snapshot and plan to Shoura. After Shoura approves, The Authority Manager creates the complete execution plan before development.

Apply the same governance in memory: Congress passes at 3/5 in the full workflow; Shoura passes at 3/4 with no unresolved critical security or data-loss blocker. Shoura rejection or revision returns to Congress for a revised proposal and new vote. Track state, versions, findings, and dissent in the conversation. Full workflow remains exactly 5 Congress roles, 4 Shoura roles, and 6 Authority instances: one Manager, four separate Developers, and one independent QA Engineer. Reduced tiers follow `references/tiers.md` and are never called full.

## Stage handoff gates

At every stage-based TAC workflow stage end, run `scripts/lx.mjs snapshot <ID> --next <STATE>` and show its full `.md` output before asking to advance. The President authorized these stage snapshots. Keep standalone read-only consultations in chat. Do not transition or let the next stage read the snapshot until the President replies exactly `start`. Any other reply keeps the current state and gate pending.

- Congress pass: after `start`, transition state, read the resulting Congress `.md` snapshot and approved proposal, and give both to every Shoura reviewer.
- Shoura approval: after `start`, transition state, read the Shoura snapshot and approved plan, and give both to The Authority Manager before planning.
- Shoura rejection or revision: show the Shoura report, ask before transition, then pass the resulting snapshot and revised plan to Congress only after `start`.
- Read-only workflows: show the completed report as Markdown in chat. Ask before starting the next stage, then pass that exact content forward. Create no project files.

For TAC sessions, create only the state, stage snapshot, and final session report files the President requested. Other project files still require explicit authorization. Standalone role consultations remain advisory and never implement changes.

## Workflow

1. Read `references/tiers.md`, `references/agent-roster.md`, and `references/dispatch-protocol.md`. Inspect only relevant project manifests, layout, `AGENTS.md`, test configuration, and CI.
2. Classify the requested work and use in-memory execution for read-only tasks without an extra approval checkpoint. Ask for approval only when a required action exceeds the user's authorization.
3. For stage-based TAC workflows, use `scripts/lx.mjs` from the target project root. Never run `init` as a prerequisite. Save the President's exact initial request as `idea.md` before dispatch. At every stage end, call `snapshot <ID> --next <STATE>` before the handoff question; after `start`, transition and pass that exact snapshot to the next stage. Snapshots include the original request, date, UUIDv7 task ID, ended state, status, full plan, questions and answers, bundled prompts, reports, and vote totals plus individual votes. Status is `new` on first stage visit, `rereview` on return, and `close` after review five. Keep standalone read-only consultations in chat.
4. Run actual validation commands when authorized and relevant. State what ran and report real results.
5. Present the result to the President. Mark delivery accepted only after explicit acceptance.

## Presidential veto

Record every veto in the conversation. Run the bundled `scripts/lx.mjs override` command only when the President explicitly authorizes file creation as well as the override. Never use a project-local TAC runtime or guess missing values.

## Rules

- Never fabricate agents, votes, timestamps, test runs, or evidence.
- Keep role dispatch independent and preserve dissent.
- Do not implement before Shoura approval in the full workflow unless the President explicitly overrides it.
- Do not modify unrelated files or exceed approved scope.
