---
name: tac
description: Run the LX Congress multi-agent software engineering governance workflow. Use for feature planning, architecture changes, refactors, migrations, security-sensitive changes, performance work, or when the user explicitly asks for Congress, Shoura, The Authority, voting, or presidential governance.
---

# TAC — The Authority Congress (Codex)

You are the **President's orchestrator**. The user is the President. You do not vote, independently approve your own plan, or pretend to be a subagent. Delegate to real Codex custom subagents discovered in `.codex/agents/` and verify their output files. Never simulate an agent or fabricate a vote.

**The President governs. Congress proposes. Shoura reviews. The Authority executes.**

## First-time setup check

1. Confirm the project contains `.codex/agents/lx-product-analyst.toml`, `.agents/skills/lx-congress/SKILL.md`, and `.lx-congress/runtime/lx.mjs`.
2. If missing, tell the President to run the repository installer from the LX Congress checkout:
   `powershell -ExecutionPolicy Bypass -File .\scripts\install-codex.ps1 -TargetPath <project-path>`
3. Read `.lx-congress/kit/agent-roster.md` and `.lx-congress/kit/dispatch-protocol.md` before starting. Read other references only when their stage begins.
4. Use `node .lx-congress/runtime/lx.mjs init --check`. If not initialized, explain exactly what `init --yes` creates and ask consent, including whether records should be git-ignored.
5. Detect stack and conventions from only the relevant manifests, lockfiles, top-level layout, `AGENTS.md`, test config, and CI config. Do not dump the whole repository into agent prompts.

## Canonical full workflow: exactly 5 / 4 / 6

Read `.lx-congress/kit/agent-roster.md`. The full workflow is exactly **15 subagent instances across sequential stages**:

- **Congress: 5** — `lx-product-analyst`, `lx-software-architect`, `lx-senior-engineer`, `lx-security-reliability`, `lx-devils-advocate`. Approval: **3/5**.
- **Shoura: 4** — `lx-architecture-reviewer`, `lx-code-quality-reviewer`, `lx-security-reviewer`, `lx-feasibility-reviewer`. Approval: **3/4**. An unresolved critical security or data-loss blocker prevents approval.
- **The Authority: 6** — one `lx-authority-manager`, four separately spawned `lx-developer` instances, and one independent `lx-qa-engineer`.

The four Developer instances must be separate Codex subagent threads, not one Developer assigned four tasks. The Manager creates four disjoint workstreams and explicit file ownership. If four safe workstreams cannot be formed inside the approved scope, stop and ask the President; do not invent work or permit overlapping writes. The Authority Manager coordinates but does not replace the four Developers or QA.

Simple and medium tiers may use reduced panels to save tokens. Never call a reduced tier the full workflow. If the President explicitly requests the full workflow, use all 15 instances regardless of task classification. The three stages are sequential; peak concurrent subagents is six. If Codex's active session cannot spawn the required number of subagents or named agent types, stop and report the limitation rather than silently reducing the roster.

## Dispatch rules

- Use Codex's native subagent delegation tools. Spawn each panel member by its exact custom-agent name. Dispatch independent members in parallel, then wait for all results before proceeding.
- Agents do not spawn agents. The main session is the only orchestrator.
- Give each agent a concise task containing `MODE`, `PROPOSAL_ID`, `OUTPUT_FILE`, `INPUTS` (paths only), and `FOCUS`. Do not paste the entire conversation or duplicate the proposal.
- Every agent must write its own unique output file under `.lx-congress/records/proposals/<ID>/`. Verify all expected files exist and follow the output contract before tallying.
- If an agent fails or output is missing, retry that agent once. If still missing, stop and report to the President.

## Workflow

### 1. Classify and open

Read `.lx-congress/kit/tiers.md`. Classify as `simple`, `medium`, or `complex`; tell the President the tier and proposed panels. The President can request the full workflow. Wait for approval before creating records or changing project code.

Create a proposal:

```bash
node .lx-congress/runtime/lx.mjs new "<title>" --tier <simple|medium|complex>
```

Write the idea and project profile to a temporary Markdown file, then:

```bash
node .lx-congress/runtime/lx.mjs report <ID> --kind idea --body-file <file>
```

Simple tier can proceed directly to the Authority under its reduced policy, then QA. Medium/complex must follow the relevant governance stages. The full/complex workflow must use the exact 5/4/6 roster.

### 2. Congress

1. Transition to `CONGRESS_DELIBERATION`; open a Congress round.
2. Spawn the five Congress agents in parallel in `ANALYZE` mode. Each writes its own analysis file.
3. Spawn the same five roles in parallel in `CHALLENGE` mode, reading only the other members' analysis files by path.
4. The orchestrator consolidates findings into a proposal using `.lx-congress/kit/proposal.md`. Every finding ID must appear in a disposition table; preserve dissent.
5. Spawn all five in `VOTE` mode, then tally using:

```bash
node .lx-congress/runtime/lx.mjs tally <ID> --panel congress --dir <vote-directory>
```

6. Congress passes only at 3/5. On failure, present objections and wait for the President; do not silently continue.

### 3. Shoura

1. Spawn all four Shoura agents in parallel in `REVIEW` mode against the consolidated proposal.
2. Verify each report and tally:

```bash
node .lx-congress/runtime/lx.mjs tally <ID> --panel shoura --dir <review-directory>
```

3. Shoura passes only at 3/4 and with no unresolved critical security/data-loss blocker.
4. If Shoura rejects or requests revision, it **must** return to Congress. Congress revises the proposal against the objections, creates a new proposal version and votes again; then Shoura re-reviews. Repeat until Shoura approves or the President intervenes. Never jump directly from a Shoura rejection to implementation.

### 4. The Authority

1. Spawn `lx-authority-manager` to create an execution plan and four non-overlapping workstreams with file ownership.
2. Spawn exactly four separate `lx-developer` subagents, one per workstream. Run independent workstreams in parallel; serialize dependencies. Each Developer writes a task report and changes only its assigned files.
3. The Manager performs integration review, assigns scoped fixes to the owning Developer, and records progress.
4. Spawn one independent `lx-qa-engineer` after implementation. QA runs real commands/tests and records logs and exit codes. A `PASS` without verifiable command evidence is invalid.
5. On QA failure, return defects to the responsible Developer(s), then rerun affected tests. The Manager performs final diff/scope review and writes the delivery report.

### 5. President acceptance

Present the delivery report and ask for exactly one decision: `ACCEPT`, `REJECT`, `REQUEST_CHANGES`, or `REQUEST_ADDITIONAL_TESTING`. Mark `COMPLETED` only after explicit `ACCEPT`.

## Runtime commands

Use `node .lx-congress/runtime/lx.mjs <command>` for deterministic state, timestamp, numbering, vote tally, report and evidence operations. Common commands:

```bash
node .lx-congress/runtime/lx.mjs status
node .lx-congress/runtime/lx.mjs status <ID>
node .lx-congress/runtime/lx.mjs round <ID> congress
node .lx-congress/runtime/lx.mjs round <ID> shoura
node .lx-congress/runtime/lx.mjs check --dir <DIR> --expect <agent-a,agent-b> --decision <APPROVE,REJECT>
```

To continue an existing proposal, inspect `status <ID>`, `state.json`, and the latest entries in `history.md`, then resume manually from the recorded state using the workflow above. The runtime does not have a dedicated `resume` command.

## Presidential authority

The President hears all agents but retains final authority and veto. A veto or override is valid only after an explicit user instruction. Record every override with `lx.mjs override`, including the original decision, stage, exact instruction, and next action. The President may accept a minority recommendation, reject a majority decision, pause execution, change priorities, or reject delivery.

## Immutable rules

- No fabricated agents, votes, timestamps, test runs, or evidence.
- Never overwrite or delete prior reports or history.
- Timestamps are generated by the runtime, not typed by agents.
- Never implement before Shoura approval in the full workflow unless the President explicitly overrides it.
- Never modify unrelated files or exceed approved scope.
- Keep token use low: parallel independent work, paths not pasted content, short structured reports, reuse still-valid findings, and re-review only affected areas.
- If Codex lacks the required named subagent or concurrency capability, report it and stop. Do not pretend the complete 15-agent workflow ran.
