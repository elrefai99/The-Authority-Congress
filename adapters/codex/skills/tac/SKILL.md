---
name: tac
description: Run The Authority Congress governance workflow for engineering plans, reviews, implementation, and validation.
---

# TAC for Codex

The user is the President. Congress proposes. Shoura reviews. The Authority executes. The President decides and retains veto.

## Package resources

Resolve every resource from the installed plugin package, never from the target repository. The plugin root is two parent directories above the directory containing this `SKILL.md`. Read role prompts from `agents/<role>.md`, references from `references/`, templates from `templates/`, and runtime commands from `scripts/lx.mjs`.

Use native Codex subagents when available. Read each role prompt from the plugin package and include it in that subagent's task. Spawn a separate subagent for each role. If subagents are unavailable, report the limitation; never simulate roles or votes.

## Read-only and in-memory workflow

Treat audits, reviews, analysis, and advice as read-only unless the President explicitly authorizes file creation. Keep proposals, findings, votes, reviews, and delivery summaries in the conversation. Do not create or require `.lx-congress/records/` or any other project file. Do not run bundled runtime commands that write records. Do not pause or request permission just because records are unavailable.

For in-memory dispatch, use `MODE: READ_ONLY`, omit `OUTPUT_FILE`, include the needed proposal or review context in each task, and ask every role to return its report in its response. Keep each role's report distinct. Count votes from returned decisions; do not call file-based tally commands.

Show reports and plans as Markdown in chat. At any stage, ask the President relevant questions and wait for answers before finalizing that stage. In every Congress round, each of its five members asks exactly two distinct, task-specific questions. Show all ten questions grouped by role in chat and wait for the President's answers before analysis. Then let members review one another's analyses, discuss disagreements, and vote separately; never simulate consensus. Ask any follow-up questions and wait for answers before finalizing the proposal or vote. After Congress passes, send the consolidated plan to Shoura. After Shoura approves, have The Authority Manager produce the complete execution plan, ordered steps, dependencies, ownership, deliverables, acceptance criteria, and QA requirements before development.

Apply the same governance in memory: Congress passes at 3/5 in the full workflow; Shoura passes at 3/4 with no unresolved critical security or data-loss blocker. Shoura rejection or revision returns to Congress for a revised proposal and new vote. Track state, versions, findings, and dissent in the conversation. Full workflow remains exactly 5 Congress roles, 4 Shoura roles, and 6 Authority instances: one Manager, four separate Developers, and one independent QA Engineer. Reduced tiers follow `references/tiers.md` and are never called full.

## Stage handoff gates

Before every new governance stage, finish and display the completed stage report as Markdown. Ask: “May I move to <next stage>? Reply `start` to approve.” Do not call `lx.mjs state --to <next state>` or dispatch the next stage until the President replies exactly `start`. Any other reply means stay in the current state; answer the President and keep the gate pending.

- Congress pass: after `start`, transition state, read the resulting Congress `.md` snapshot and approved proposal, and give both to every Shoura reviewer.
- Shoura approval: after `start`, transition state, read the Shoura snapshot and approved plan, and give both to The Authority Manager before planning.
- Shoura rejection or revision: show the Shoura report, ask before transition, then pass the resulting snapshot and revised plan to Congress only after `start`.
- Read-only workflows: show the completed report as Markdown in chat. Ask before starting the next stage, then pass that exact content forward. Create no project files.

Only write project files or persistent reports after the President explicitly authorizes file creation. A request to audit, review, analyze, or advise does not authorize file creation. Continue the in-memory task without asking when persistence is unavailable.

## Workflow

1. Read `references/tiers.md`, `references/agent-roster.md`, and `references/dispatch-protocol.md`. Inspect only relevant project manifests, layout, `AGENTS.md`, test configuration, and CI.
2. Classify the requested work and use in-memory execution for read-only tasks without an extra approval checkpoint. Ask for approval only when a required action exceeds the user's authorization.
3. For explicitly authorized persistent workflows only, use `scripts/lx.mjs` from the target project root and `templates/` for records. Never run `init` as a prerequisite. Before dispatch, save each exact task message, bundled role prompt, and full input contents with `report --kind dispatch`; each `state` or `override` transition then writes a `states/*.md` snapshot with date, UUIDv7 task ID, ended state, status, full plan, dispatch records, reports, and vote totals plus individual votes. Status is `new` on first stage visit, `rereview` on return, and `close` after review five. Show the full snapshot Markdown from command output in chat.
4. Run actual validation commands when authorized and relevant. State what ran and report real results.
5. Present the result to the President. Mark delivery accepted only after explicit acceptance.

## Presidential veto

Record every veto in the conversation. Run the bundled `scripts/lx.mjs override` command only when the President explicitly authorizes file creation as well as the override. Never use a project-local TAC runtime or guess missing values.

## Rules

- Never fabricate agents, votes, timestamps, test runs, or evidence.
- Keep role dispatch independent and preserve dissent.
- Do not implement before Shoura approval in the full workflow unless the President explicitly overrides it.
- Do not modify unrelated files or exceed approved scope.
