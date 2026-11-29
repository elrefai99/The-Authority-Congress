# LX Congress for Codex

This package includes the Codex skill. Install the project-scoped named agents and runtime with the repository installer before using the complete 5/4/6 workflow.

```powershell
.scriptsinstall-codex.ps1 -TargetPath .
```

Then start Codex in the target project and invoke `$tac`. `$lx-congress` remains as a backward-compatible alias. Direct advisory commands: `$tac-congress`, `$tac-shoura`, `$tac-authority`; explicit Presidential override: `$tac-veto`.

The plugin manifest registers the skill; the installer places the 12 custom agent definitions under `.codex/agents/` because Codex discovers project-scoped custom agents there.

Full workflow: 5 Congress + 4 Shoura + 6 The Authority = 15 subagent instances. Peak concurrent subagents: 6.
