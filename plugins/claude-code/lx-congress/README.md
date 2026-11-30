# LX Congress

A native Claude Code plugin for multi-agent software engineering governance.

## Load locally

```bash
claude --plugin-dir ./lx-congress  # when extracted from the plugin ZIP
# or: claude --plugin-dir ./dist/claude-code/lx-congress  # from the source repository
```

## Invoke

- `/lx-congress:tac <idea>` — primary full workflow.
- `/lx-congress:run <idea>` — backward-compatible full workflow alias.
- `/lx-congress:tac-congress` — advisory Congress consultation only.
- `/lx-congress:tac-shoura` — advisory Shoura consultation only.
- `/lx-congress:tac-authority` — consult Authority Manager only.
- `/lx-congress:tac-veto <ID> ...` — explicit Presidential override.

The plugin bundles skills, role prompts, references, templates, and runtime. Read-only work stays in chat. Project records require explicit authorization.
