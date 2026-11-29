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
codex plugin marketplace add <OWNER>/<REPO>
codex plugin add lx-congress@lx-congress
```

Invoke the primary bundled skill in Codex with `$tac`. `$lx-congress` remains a backward-compatible alias. Direct advisory consultations: `$tac-congress`, `$tac-shoura`, `$tac-authority`. Explicit Presidential override: `$tac-veto`.

**Codex agent-role limitation:** Codex plugins currently distribute bundled skills, but custom subagent TOML roles are still project/user configuration files, not plugin components. The Codex plugin install makes the workflow skill available; to enable the named 12 agent definitions for the full 5/4/6 workflow, clone this repository and run the installer below in the target project. Do not assume plugin installation alone registered the 12 custom agents.

## Enable Codex custom agents (required for full 5/4/6)

Requires Node.js 18+ and PowerShell. From a clone of this repository, build and install into your project:

```powershell
npm install
npm run build:codex
.\scripts\install-codex.ps1 -TargetPath "C:\path\to\your-project"
```

Codex discovers project skills under `.agents/skills/` and custom agents under `.codex/agents/`. The installer adds `$tac`, direct advisory skills, `$tac-veto`, and legacy `$lx-congress`. The installer refuses to overwrite existing managed destinations unless `-Force` is supplied. If you want six concurrent subagents, merge this into your existing `.codex/config.toml` (do not replace the file):

```toml
[agents]
max_concurrent_threads_per_session = 6
```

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
- Every stage, vote, revision, QA result, and delivery decision has a timestamped Markdown record under `.lx-congress/records/proposals/<ID>/`.
- Records are append-only; old reports are never overwritten.
- Tests and QA evidence must be real. No fabricated agent activity, votes, timestamps, or results.
- Token efficiency is built in through task tiers, parallel independent work, focused context, and delta-only revisions.

## Repository layout

```text
.claude-plugin/marketplace.json   Claude Code marketplace catalog
.agents/plugins/marketplace.json  Codex CLI marketplace catalog
plugins/claude-code/              Claude Code plugin package
plugins/codex/                    Codex plugin package
core/                             platform-neutral governance source
adapters/                         platform-specific skill adapters
scripts/install-codex.ps1         install Codex custom agent roles into a project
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
