---
name: tac
description: Run The Authority Congress governance workflow for engineering plans, reviews, implementation, and validation.
---

# TAC for Antigravity

The user is President. Congress proposes, Shoura reviews, The Authority executes, and the President decides and retains veto.

## Resources and token use

This skill is at `<plugin-root>/skills/tac/SKILL.md`. Resolve `<plugin-root>` from its loaded filesystem path. Read roles from `<plugin-root>/agents/`, workflow references from `<plugin-root>/references/`, templates from `<plugin-root>/templates/`, and run `<plugin-root>/scripts/lx.mjs` with the target project root as its working directory. Never search the target project for plugin resources.

Read `tiers.md`, `agent-roster.md`, `dispatch-protocol.md`, and `token-efficiency.md` under `<plugin-root>/references/`. Inspect only project files relevant to the task. Classify the tier first; give roles only relevant context, pass paths instead of repeated contents, never forward the full conversation, and reuse valid analysis. Run independent roles in parallel. For revisions send only changed sections and unresolved objections. Keep summaries short; retain evidence in reports. Do not reduce required reviews or safeguards to save tokens.

## Start and session

Keep `$tac` and `$tac-*` discussions active across turns. Use the task already present in the conversation; ask one concise question only if no actionable task exists. Do not finalize until the President asks. `start` approves only the named stage handoff, not implementation or session completion.

For active `$tac`, classify the task and tier, then run `<plugin-root>/scripts/lx.mjs new "<title>" --tier <tier> --idea "<exact request>"` from the target project root. After panel confirmation, run `round <ID> congress` before dispatch. This standing authorization covers TAC records only; implementation files need separate authorization. Record reports and snapshots as the workflow proceeds. At completion, create one session report under `.lx-congress/records/` only after explicit file authorization; otherwise report in chat.

If the command runner fails before a command starts, retry once. If it fails again, do not abandon the discussion or ask the President to repeat context. Continue in chat using available instructions, state that no record was written, and do not claim commands ran. Never fabricate role outputs, votes, timestamps, or validation. If required roles or resources are unavailable, state that limitation and continue only with work supported by available evidence.

Standalone audits, reviews, and advice stay in chat. Do not change TAC state or call another stage. Create a report only after explicit file authorization. For in-memory dispatch, use `MODE: READ_ONLY`, omit `OUTPUT_FILE`, give each role the needed context, keep reports distinct, and count votes only from returned reports.

## Congress and Shoura

Congress members ask exactly three distinct, task-specific, challenging questions each, labeled `QUESTION 1:`, `QUESTION 2:`, and `QUESTION 3:`. Validate question files against task context with the bundled runtime's `check --questions`; the check is heuristic. After answers, agents analyze independently and separate facts, assumptions, and unknowns. Keep reports private until the President replies exactly `start`. Then challenge evidence, failure paths, and alternatives; preserve dissent. Discuss the draft, resolve material questions, and vote independently with reasons, evidence, and dispositions for major objections.

Congress passes at 3/5. Shoura needs unanimous 4/4 approval and no unresolved critical security or data-loss objection; it may approve, reject, or return for revision. Only a return reopens Congress. Rejection stops unless the President overrides it. Full workflow means exactly five Congress roles, four Shoura roles, and six Authority instances: one Manager, four separate Developers, and one independent QA Engineer. Reduced tiers follow `tiers.md` and are never called full.

## Handoffs and execution

Before each active-stage handoff, run the bundled runtime's `snapshot <ID> --next <STATE>` from the target project root and show the complete `.md` output. Do not transition or pass it to the next stage until the President replies exactly `start`.

- Congress pass: after `start`, transition; give every Shoura reviewer the Congress snapshot and approved proposal.
- Shoura approval: after `start`, transition; give the Authority Manager the Shoura snapshot and approved plan.
- Shoura return: show the report and ask before transition; after `start`, pass objections and the revised plan to Congress. Rejection stops unless overridden.
- Read-only stages stay in chat; keep kickoff records and ask before starting the next stage.

Do not implement before Shoura approval in the full workflow unless the President explicitly overrides it. Keep implementation within authorized scope. Record every veto in the conversation; run `override` only after the President explicitly authorizes both file creation and the override. Never guess missing values.
