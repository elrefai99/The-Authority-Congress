# Repository Guidelines

## Project Structure

`core/` holds platform-neutral workflow rules, role definitions, and report templates. `adapters/` contains platform-specific build logic and source skills. `build.mjs` combines them into `dist/`; packaged plugin files live in `plugins/`. Marketplace catalogs are under `.claude-plugin/` and `.agents/plugins/`. `scripts/` contains the Codex installer, and `test/smoke.mjs` checks the source registry and generated packages.

## Build, Test, and Development

Use Node.js 20 or newer, including Node.js 26, or Bun. There are no third-party dependencies.

- `npm run build` builds both available platform packages.
- `npm run build:codex` or `npm run build:claude` builds one platform.
- `npm test` runs the smoke checks.
- `bun run build:bun` builds both available platform packages with Bun.
- `bun run test:bun` runs the test suites and smoke checks with Bun.

Build output goes to `dist/`. After changing shared rules or adapters, rebuild and inspect affected generated files before committing. CI runs Node.js 20, 22, and 26 on Windows, Ubuntu, and macOS, plus Bun on Ubuntu.

## Code and Content Style

Use JavaScript ES modules (`.mjs`) and two-space indentation, matching existing files. Keep platform-independent behavior in `core/`; put platform-specific behavior in its adapter. Keep role IDs aligned across `core/roles.json` and `core/roles/<id>.md`. Use kebab-case for role and adapter identifiers, and preserve the existing Markdown heading and template conventions. No formatter or linter is configured.

## Testing

Run `npm test` or `bun run test:bun` after changes; run the matching build command when editing build inputs. Smoke tests are in `test/smoke.mjs`; name any added test files descriptively and use `.mjs`. Live plugin behavior still requires validation in the target host.

## Commits and Pull Requests

The available Git history is too limited to establish a firm commit convention. Use a short, imperative subject; Conventional Commit prefixes such as `feat:` and `fix:` fit the observed history. Pull requests should explain the user-visible change, list validation commands and results, link related issues, and include screenshots only for visual changes. Call out changes to generated packages and verify they match their source.

## Configuration and Generated Files

Do not commit secrets or machine-specific configuration. Treat `core/` and `adapters/` as build inputs; update generated `plugins/` content when the change affects distributable packages. Avoid hand-editing `dist/`, which is generated output.

## Permissions

Global rule:

- Ask the user first before making any code change.
- Show the intended change for review when possible.
- Wait for the user to accept or reject the change before editing project code, never change code else take premition from me.
- Always keep the changes in the code to be as simple as possible, straight to the point, with no comments added

### Allow

- Read tracked project files needed for the task.
- Read source code under `src/`, configuration under `config/`, and docs such as `README.md`, `CLAUDE.md`, and this file.
- Create new source or documentation files when they are required for the requested change.
- Edit application code, route files, models, security, utilities, tests, and markdown documentation.
- Update `package.json` when the task explicitly requires script or dependency changes.
- Run safe repo-local commands such as `rg`, `ls`, `sed`, `git status`, `pnpm lint`, and `pnpm test`.

### Deny

- Do not read, print, or copy secrets from `.env`, `.env.dev`, or any credential file.
- Do not modify `.env`, `.env.dev`, or other secret-bearing files unless the user explicitly asks.
- Do not modify `node_modules/`, generated caches, or log files.
- Do not change `pnpm-lock.yaml` unless dependency work is part of the task.
- Do not delete files, rename major directories, or rewrite large parts of the codebase without explicit approval.
- Do not run destructive git or shell commands such as `git reset --hard`, `git checkout --`, or broad `rm` operations.
- Do not alter deployment/infrastructure files (`Dockerfile`, `docker-compose.yml`, `ecosystem.config.cjs`) unless the task explicitly requires it.

## Token Efficiency
- Read only files relevant to the current task.
- Avoid scanning the entire repository unless necessary.
- Avoid repeating information already established.
- Keep responses concise.
- Do not generate documentation unless requested.
- Do not perform unnecessary tool calls.
- Summarize important context when starting a new task.
