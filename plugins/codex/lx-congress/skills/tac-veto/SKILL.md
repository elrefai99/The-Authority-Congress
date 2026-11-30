---
name: tac-veto
description: Record an explicit Presidential override of a TAC decision.
---

# Presidential veto

Only on explicit Presidential instruction, run the bundled runtime from the target project root: `node "<plugin-root>/scripts/lx.mjs" override <ID> --stage "..." --original "..." --instruction "..." --to <STATE> [--reason "..."] [--next "..."]`.

Resolve `<plugin-root>` from this installed skill's location. Never use a project-local TAC runtime. Never guess missing required values. The runtime appends the Presidential decision and history.
