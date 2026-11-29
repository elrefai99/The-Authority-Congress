# LX Congress

A native Claude Code plugin for multi-agent software engineering governance.

## Load locally

```bash
claude --plugin-dir ./lx-congress  # when extracted from the plugin ZIP
# or: claude --plugin-dir ./dist/claude-code/lx-congress  # from the source repository
```

## Invoke

- `/lx-congress:run init` — initialize the current project after reviewing the proposed write.
- `/lx-congress:run <idea>` — start a proposal.
- `/lx-congress:run status [ID]` — inspect workflow state.

The plugin installs its own skill and namespaced agents. Project records are stored under `.lx-congress/`.
