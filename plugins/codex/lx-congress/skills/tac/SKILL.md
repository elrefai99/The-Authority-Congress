---
name: tac
description: Run The Authority Congress governance workflow for engineering plans, reviews, implementation, and validation.
---

# TAC for Codex

The user is the President. Congress proposes. Shoura reviews. The Authority executes. The President decides and retains veto.

## Package resources

This skill is self-contained. Resolve every resource from the installed directory containing this `SKILL.md`, never from the target repository. The plugin root is two parent directories above the directory containing this `SKILL.md`. Read role prompts from `agents/<role>.md`, references from `references/`, templates from `templates/`, and runtime commands from `scripts/lx.mjs`.

Use the host's native subagent delegation. Before each dispatch, read that role's complete prompt from the plugin package and include it in the subagent task. Spawn a separate subagent for each role and each Developer workstream. If subagents are unavailable, report the limitation; never simulate roles or votes.

## Workflow

1. Read `references/tiers.md`, `references/agent-roster.md`, and `references/dispatch-protocol.md`. Inspect only relevant project manifests, layout, `AGENTS.md`, test configuration, and CI.
2. Classify the work as simple, medium, or complex. State the tier and panel. Get the President's approval before opening records or editing project files.
3. Run the bundled runtime from the target project root: `node "<plugin-root>/scripts/lx.mjs" new "<title>" --tier <tier>`. The runtime creates `.lx-congress/records/` as workflow output; no preinstalled project runtime, skills, or agents are required. Do not run `init` as a prerequisite.
4. Follow `references/state-machine.md`, `references/voting-and-revision.md`, and the applicable stage references. Use `templates/` for reports. Each role writes a unique report under the proposal directory.
5. Congress approval requires 3/5 in the full workflow. Shoura approval requires 3/4 and no unresolved critical security or data-loss blocker. Shoura rejection or revision returns to Congress for a new version and vote.
6. Full workflow is exactly 5 Congress roles, 4 Shoura roles, and 6 Authority instances: one Manager, four separate Developers, and one independent QA Engineer. Medium and simple tiers use the panels and Developer counts in `references/tiers.md`; never label a reduced panel full.
7. Run actual validation commands and record evidence. Present the delivery report to the President. Mark completed only after explicit acceptance.

## Presidential veto

Run only on explicit Presidential instruction. Invoke `node "<plugin-root>/scripts/lx.mjs" override <ID> --stage "..." --original "..." --instruction "..." --to <STATE> [--reason "..."] [--next "..."]` from the target project root. Record the exact instruction. Never guess required values.

## Rules

- Never fabricate agents, votes, timestamps, test runs, or evidence.
- Preserve prior reports and history. Do not overwrite records.
- Do not implement before Shoura approval in the full workflow unless the President explicitly overrides it.
- Do not modify unrelated files or exceed approved scope.
- Keep role dispatch independent and record dissent.
