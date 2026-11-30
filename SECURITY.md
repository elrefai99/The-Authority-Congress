# TAC security policy

## Supported versions

Only the latest release receives security fixes.

## Reporting a vulnerability

Do not open a public issue.

Report privately through [GitHub security advisories](https://github.com/elrefai99/The-Authority-Congress/security/advisories/new).
If that is unavailable, email elrefai99@gmail.com.

Include:
- TAC version and host platform (Claude Code, Codex, Antigravity, Cursor)
- OS and Node.js version
- Steps to reproduce and observed impact

Redact secrets and private repository content.

## Response

- Acknowledgement within 72 hours
- Status update within 7 days
- Fix and advisory published after a patch release

## Scope

In scope:
- Write guard bypass in `guard.mjs` (agents writing outside `.lx-congress/records/proposals/`, editing existing records, or touching orchestrator-owned files)
- Path traversal or arbitrary file write/overwrite through `lx.mjs` (`report`, `snapshot`, `override`, `--dir`, `--body-file`)
- Governance bypass: state transitions, vote tally, or blocker handling that skips Congress or Shoura without a recorded `PRESIDENTIAL_OVERRIDE`
- Stage gate bypass (advancing without the exact `start`)
- Secrets or private data leaking into records, snapshots, or dispatch files
- Command injection through proposal IDs, flags, or file names
- Malicious content shipped in built plugins, the install scripts, or the marketplace manifests
- Generated `plugins/` content that differs from its `core/` and `adapters/` source

Out of scope:
- Vulnerabilities in the host agents (Claude Code, Codex, Antigravity, Cursor) themselves
- Model behavior or prompt injection that does not defeat a TAC control
- Running TAC with host permissions broader than you intended
- Committing `.lx-congress/` records that contain secrets you supplied
- Issues requiring prior write access to the plugin directory
- Denial of service through large inputs alone
