# Contributing to TAC

## Before you start

- Bugs and features: use the issue forms. Blank issues are disabled.
- Vulnerabilities: do not open an issue. See [SECURITY.md](SECURITY.md).
- For large changes, open a feature request first and agree on scope before coding.

## Repository layout

| Path | Purpose |
| --- | --- |
| `core/` | Platform-neutral roles, workflow rules, templates, runtime |
| `core/roles.json`, `core/roles/` | Role registry and prompts; IDs must match |
| `core/runtime/` | `lx.mjs` (state, records, tally) and `guard.mjs` (write guard) |
| `adapters/` | Platform-specific build logic and source skills |
| `plugins/` | Generated, distributable packages (committed) |
| `dist/` | Generated build output (do not hand-edit) |
| `examples/` | Example snapshots |
| `test/smoke.mjs` | Build and governance smoke checks |

Keep platform-independent behavior in `core/`. Put host-specific behavior in its adapter.

## Requirements

- Node.js 20 or newer, including Node.js 26, or Bun
- No third-party dependencies; justify any addition

## Development

```sh
npm run build
npm test
```

With Bun:

```sh
bun run build:bun
bun run test:bun
```

Single target: `npm run build:codex`, `build:claude`, `build:antigravity`, `build:cursor`.

## Rules

- JavaScript ES modules (`.mjs`), two-space indentation, kebab-case IDs.
- Edit `core/` and `adapters/`, never `dist/`. Rebuild and commit the matching `plugins/` output; the smoke test fails if they differ.
- Keep role IDs aligned across `core/roles.json` and `core/roles/<id>.md`.
- Governance changes (thresholds, tiers, gates, blockers, write guard) need a smoke-test assertion that fails without the change.
- No secrets, tokens, or private paths in code, examples, or records.
- Do not weaken the guard or the `start` gate to ease a workflow.

## Security-sensitive changes

Changes to `guard.mjs`, `lx.mjs` file handling, the state machine, vote tally, or install scripts must state the threat addressed, include a failing-without-the-fix test, and note any behavior change.

## Pull requests

Title: `type(scope): imperative summary`, lowercase, no trailing period.

| Type | Use for |
| --- | --- |
| `feat` | New capability |
| `fix` | Bug fix |
| `refactor` | Restructure, no new capability |
| `chore` | Small maintenance |
| `docs` | Documentation only |

Body: what changed, why, the output of `npm run build` and `npm test`, and what you did not test. Call out changes to generated packages and confirm they match source. Live plugin behavior must be validated in the target host; say which host you used.

## AI-assisted contributions

Agents must follow [AGENTS.md](AGENTS.md): ask before changing code, keep changes minimal, never read or modify secret files, no destructive git or shell commands. Disclose AI assistance in one line at the end of the PR body.

## License

By contributing, you agree your contributions are licensed under the repository [LICENSE](LICENSE).
