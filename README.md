<div align="center">
  <h1><img src="assets/authority-congress-horizontal-2400.png" alt="The Authority Congress" width="720"></h1>

  <p><strong>The President governs. Congress proposes. Shoura reviews. The Authority executes.</strong></p>
  <p>
    <a href="#installation">Install</a> ·
    <a href="#quickstart">Quickstart</a> ·
    <a href="#documentation">Documentation</a> ·
    <a href="https://github.com/elrefai99/The-Authority-Congress">Website</a>
  </p>
</div>

TAC is a governance workflow for coding agents. It moves engineering work through independent analysis, adversarial review, controlled implementation, QA, and a final decision by the President: you.

Read-only audits run in memory. Proposals, findings, votes, and reviews stay in the conversation. TAC does not create target-project files unless you explicitly authorize file creation.

## Installation

TAC ships self-contained plugins for Codex CLI, Claude Code, Google Antigravity, and Cursor. Skills, role prompts, protocols, templates, and runtime stay inside each plugin; TAC does not install files into target repositories.

### Codex CLI

Add the marketplace, refresh it, then install **LX Congress** from Codex’s `/plugins` browser:

```bash
codex plugin marketplace add elrefai99/The-Authority-Congress
codex plugin marketplace upgrade lx-congress
```

### Claude Code

```bash
claude plugin marketplace add elrefai99/The-Authority-Congress
claude plugin install lx-congress@lx-congress
```

### Google Antigravity

Build and install the bundled plugin with the Antigravity CLI:

```bash
npm run build:antigravity
agy plugin install ./plugins/antigravity/lx-congress
```

### Cursor

Open **Customize → Plugins** and import this repository. The root `.cursor-plugin/marketplace.json` points to the bundled Cursor plugin.
## Quickstart

In Codex, invoke the primary workflow with `$tac`:

```text
$tac Review the authentication flow for security and reliability risks.
$tac-congress Analyze this proposal and identify trade-offs.
$tac-shoura Review this proposal for blockers and missing requirements.
$tac-authority Advise on implementation sequencing and ownership.
$tac-veto Record my explicit decision to override proposal <ID> at <stage> because <reason>.
```

`$tac-veto` acts only on an explicit Presidential instruction. In Claude Code, use the matching `/lx-congress:tac`, `/lx-congress:tac-congress`, `/lx-congress:tac-shoura`, `/lx-congress:tac-authority`, and `/lx-congress:tac-veto` skills. `$lx-congress` and `/lx-congress:run` remain compatibility aliases. In Antigravity and Cursor, invoke `/tac`, `/tac-congress`, `/tac-shoura`, `/tac-authority`, and `/tac-veto`.

## How It Works

| Role | Members | Responsibility |
|---|---:|---|
| President | You | Set goals and scope, decide at governance gates, accept delivery, or explicitly veto a decision. |
| Congress | 5 | Analyze requirements, architecture, feasibility, security, and counterarguments. Passes with 3/5 approvals in the full workflow. |
| Shoura | 4 | Review architecture, code quality, security, and feasibility. Requires unanimous 4/4 approval and no unresolved critical security or data-loss blocker. |
| The Authority | 6 | One Manager, four separate Developers with distinct ownership, and one independent QA Engineer. |

Simple uses 3 Congress members, 2 Shoura members, and 1 Developer. Medium uses 4, 3, and 2. Full uses all 5 Congress roles, all 4 Shoura roles, and all 4 Developers. Every tier has one Manager and one independent QA Engineer.

## Workflow and Governance

1. **Frame the work.** TAC classifies scope and selects a simple, medium, or full workflow.
2. **Congress proposes.** Members submit three questions each, receive President answers, analyze independently, and vote. Congress needs 3 of 5 approvals.
3. **Shoura reviews.** Four reviewers identify objections and produce a detailed plan. Shoura needs unanimous 4 of 4 approval. Open security and critical data-loss objections block override, execution, and delivery.
4. **Revise when requested.** Shoura may approve, reject, or return the proposal. Only a return starts a new Congress version and vote; outright rejection stops unless the President explicitly overrides it.
5. **The Authority executes.** After Shoura approval, the Manager coordinates separate Developer workstreams. Independent QA runs relevant checks and reports actual evidence.
6. **The President decides.** You accept, reject, request changes, or request more testing. Only an explicit instruction can override a vote or skip a governance stage.

At every stage handoff, TAC shows the completed Markdown report and waits for your exact `start` before changing state or dispatching the next group.

Read-only work stays entirely in the conversation, including review findings and proposal revisions. TAC does not pause because records are unavailable. Persistent reports or other project files require your explicit authorization; TAC keeps the governance model and vote thresholds in either mode.

## Skills

| Skill | Use it for | Codex |
|---|---|---|
| [TAC](plugins/codex/lx-congress/skills/tac/SKILL.md) | Full governance workflow | `$tac` |
| [Congress](plugins/codex/lx-congress/skills/tac-congress/SKILL.md) | Independent proposal analysis | `$tac-congress` |
| [Shoura](plugins/codex/lx-congress/skills/tac-shoura/SKILL.md) | Independent proposal review | `$tac-shoura` |
| [Authority](plugins/codex/lx-congress/skills/tac-authority/SKILL.md) | Execution strategy and ownership advice | `$tac-authority` |
| [Presidential veto](plugins/codex/lx-congress/skills/tac-veto/SKILL.md) | Record an explicit override | `$tac-veto` |
| [LX Congress alias](plugins/codex/lx-congress/skills/lx-congress/SKILL.md) | Backward-compatible TAC workflow | `$lx-congress` |

## Cross-Platform Support

| Platform | Status |
|---|---|
| Windows | Supported |
| Linux | Supported |
| macOS | Supported |

TAC supports Node.js 20 or newer, including Node.js 26, and Bun. CI builds and tests on Windows, Ubuntu, and macOS with Node.js 20, 22, and 26, plus Bun on Ubuntu. Multi-agent workflows use native subagents provided by each coding agent.

The adapter matrix separates runtime controls from host guarantees. TAC issues signed, proposal and round scoped, single use role sessions for persistent Congress questions, analysis, and ballots. This verifies role credential possession; it cannot authenticate which host agent authored a report or isolate processes from the host operating system account. Runtime commands enforce an executable and argument allowlist, while OS level filesystem and process isolation remain host responsibilities. Vote evidence requires a retrieved source section, an exact quote, and an evidence claim matching that quote; direct decision polarity conflicts are rejected. These checks cannot establish that a claim is true or prove broader semantic entailment. Cross-platform guarantees require the repository's CI matrix; a local run verifies only its current operating system.

## Documentation

- [Role roster](core/shared/agent-roster.md)
- [Trusted governance policy](core/governance.json)
- [Adapter capability and verification matrix](core/shared/adapter-capabilities.json)
- [Workflow tiers](core/workflow/tiers.md)
- [Voting and revision loop](core/workflow/voting-and-revision.md)
- [Workflow state machine](core/workflow/state-machine.md)
- [Records and in-memory operation](core/workflow/records.md)
- [Dispatch protocol](core/workflow/dispatch-protocol.md)
- [Codex plugin package](plugins/codex/lx-congress/README.md)
- [Claude Code plugin](plugins/claude-code/lx-congress/README.md)
- [Antigravity plugin](plugins/antigravity/lx-congress/README.md)
- [Cursor plugin](plugins/cursor/lx-congress/README.md)
- [Repository guidance](AGENTS.md)

## Contributing

Keep platform-neutral rules in `core/` and host-specific behavior in `adapters/`. With Node.js, run `npm run build` and `npm test`. With Bun, run `bun run build:bun` and `bun run test:bun`. Include build and test results in your pull request.

<details>
<summary>Remove files from the legacy project installer</summary>

Run these commands from each target project where the old installer ran. They remove TAC-managed skills, agent definitions, runtime, and kit. They preserve `.lx-congress/records/`.

PowerShell:

```powershell
$skills = 'tac', 'tac-congress', 'tac-shoura', 'tac-authority', 'tac-veto', 'lx-congress'
foreach ($name in $skills) {
  Remove-Item -LiteralPath ".agents/skills/$name" -Recurse -Force -ErrorAction SilentlyContinue
}
$roles = 'product-analyst', 'software-architect', 'senior-engineer', 'security-reliability', 'devils-advocate', 'architecture-reviewer', 'code-quality-reviewer', 'security-reviewer', 'feasibility-reviewer', 'authority-manager', 'developer-1', 'developer-2', 'developer-3', 'developer-4', 'qa-engineer'
foreach ($name in $roles) {
  Remove-Item -LiteralPath ".codex/agents/lx-$name.toml" -Force -ErrorAction SilentlyContinue
}
Remove-Item -LiteralPath '.lx-congress/runtime' -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath '.lx-congress/kit' -Recurse -Force -ErrorAction SilentlyContinue
```

Linux and macOS:

```bash
for name in tac tac-congress tac-shoura tac-authority tac-veto lx-congress; do
  rm -rf ".agents/skills/$name"
done
for name in product-analyst software-architect senior-engineer security-reliability devils-advocate architecture-reviewer code-quality-reviewer security-reviewer feasibility-reviewer authority-manager developer-1 developer-2 developer-3 developer-4 qa-engineer; do
  rm -f ".codex/agents/lx-$name.toml"
done
rm -rf .lx-congress/runtime .lx-congress/kit
```

After cleanup, refresh the marketplace with the install commands above. In Codex `/plugins`, remove the old LX Congress install and install it again.

</details>

## License

See [LICENSE](LICENSE).
