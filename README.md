# LX Congress

**A multi-agent software engineering governance system for Claude Code and OpenAI Codex.**

> The President governs. Congress proposes. Shoura reviews. The Authority executes.

LX Congress provides independent analysis, adversarial review, recorded voting, mandatory revision loops, controlled implementation, independent QA, and final Presidential acceptance.

## Full workflow: 15 subagent instances

| Institution | Agents | Approval / responsibility |
|---|---:|---|
| Congress | **5** | Product Analyst, Software Architect, Senior Engineer, Security & Reliability Engineer, Devil's Advocate. Passes at 3/5. |
| Shoura Council | **4** | Architecture, Code Quality, Security, and Feasibility Reviewers. Passes at 3/4; critical unresolved security/data-loss blockers prevent approval. |
| The Authority | **6** | 1 Manager + 4 separately spawned Developers + 1 independent QA Engineer. |
| **Total** | **15** | Three sequential stages; peak concurrent subagents is 6. |

The four Developers are four distinct subagent instances, not one Developer receiving four tasks. Simple and medium tiers may use reduced panels; an explicitly requested full workflow always uses 5/4/6.

## Install from the GitHub marketplace

After this repository is public, replace `<OWNER>/<REPO>` with its GitHub owner/repository slug.

### Claude Code

```bash
claude plugin marketplace add <OWNER>/<REPO>
claude plugin install lx-congress@lx-congress
```

Invoke it in Claude Code:

```text
/lx-congress:tac init
/lx-congress:tac <your task>
/lx-congress:tac-congress
/lx-congress:tac-shoura
/lx-congress:tac-authority
/lx-congress:tac-veto <ID> ...
# Legacy alias: /lx-congress:run <your task>
```

### Codex CLI

```bash
codex plugin marketplace add elrefai99/The-Authority-Congress
codex plugin marketplace upgrade lx-congress
```

Open Codex, run `/plugins`, and install **LX Congress** from the marketplace. Invoke `$tac`; `$lx-congress` remains a backward-compatible alias. Direct consultations: `$tac-congress`, `$tac-shoura`, and `$tac-authority`. Explicit Presidential override: `$tac-veto`.

The plugin bundles all role prompts, workflows, templates, and runtime files. Native Codex subagents receive each role prompt at dispatch. TAC does not require project-local `.codex/agents`, `.agents/skills`, or an installed `.lx-congress/runtime`.

### Upgrade from the project installer

In each project where the legacy installer ran, remove its TAC-managed skills, agents, runtime, and kit. Keep `.lx-congress/records/` to preserve prior decisions.

PowerShell:

```powershell
$skills = 'tac', 'tac-congress', 'tac-shoura', 'tac-authority', 'tac-veto', 'lx-congress'
foreach ($name in $skills) {
  Remove-Item -LiteralPath ".agents/skills/$name" -Recurse -Force -ErrorAction SilentlyContinue
}
$roles = 'product-analyst', 'software-architect', 'senior-engineer', 'security-reliability', 'devils-advocate', 'architecture-reviewer', 'code-quality-reviewer', 'security-reviewer', 'feasibility-reviewer', 'authority-manager', 'developer', 'qa-engineer'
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
for name in product-analyst software-architect senior-engineer security-reliability devils-advocate architecture-reviewer code-quality-reviewer security-reviewer feasibility-reviewer authority-manager developer qa-engineer; do
  rm -f ".codex/agents/lx-$name.toml"
done
rm -rf .lx-congress/runtime .lx-congress/kit
```

Refresh the marketplace with the commands above. In Codex, open `/plugins`, remove the old LX Congress installation, then install LX Congress again. The marketplace source is this repository; install flow is managed by the Plugins UI.

## Build and test

Requires Node.js 18+; no third-party dependencies are required.

```bash
npm run build
npm test
```

Build outputs are generated under `dist/`. The marketplace-ready plugin packages are under `plugins/`.

## Governance rules

- Congress requires 3/5 approval; Shoura requires 3/4.
- A Shoura rejection or revision request returns to Congress; no direct jump to implementation.
- The Authority is exactly six agents in the full workflow: one Manager, four separate Developers, and one independent QA Engineer.
- The President hears all agents and retains final authority and explicit veto/override powers. Every override is recorded.
- Read-only audits keep proposals, findings, votes, reviews, and delivery summaries in the conversation without project files. Persistent timestamped records under `.lx-congress/records/proposals/<ID>/` require explicit authorization.
- Records are append-only; old reports are never overwritten.
- Tests and QA evidence must be real. No fabricated agent activity, votes, timestamps, or results.
- Token efficiency is built in through task tiers, parallel independent work, focused context, and delta-only revisions.

## Repository layout

```text
.claude-plugin/marketplace.json   Claude Code marketplace catalog
.agents/plugins/marketplace.json  Codex CLI marketplace catalog
plugins/claude-code/              Claude Code plugin package
plugins/codex/                    Self-contained Codex plugin package
core/                             platform-neutral governance source
adapters/                         platform-specific skill adapters
build.mjs                         build both platform packages
```


## Platform Compatibility

TAC supports Windows, Linux, and macOS.

| Platform | Status |
|---|---|
| Windows | Supported |
| Linux | Supported |
| macOS | Supported |

### Requirements

- Node.js 18+
- Codex CLI or Claude Code
- Native subagent capabilities for multi-agent workflows

### Cross-platform design

TAC uses:

- Node.js ES modules
- `node:fs` for filesystem operations
- `node:path` for platform-independent paths
- `node:process` for process information
- `node:url` for module-relative paths

TAC does not require PowerShell, Bash, or a platform-specific shell for its runtime.

### Development tests

Run:

```bash
npm run build
npm test
```

GitHub Actions validates builds and smoke tests on Windows, Linux, and macOS.


## Verification status

Run `npm test` to validate the source registry and generated packages. A live end-to-end run still requires testing inside the installed Claude Code and Codex versions, including named subagent discovery, parallel dispatch, permissions, and the complete 5/4/6 roster. Do not claim a live 15-agent run until that test has actually been performed.

## License

MIT. See [LICENSE](LICENSE).
