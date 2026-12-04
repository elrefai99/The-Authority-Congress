---
name: tac-authority
description: Request Authority Manager advice on execution strategy and ownership.
---

# Authority Manager consultation

Read `references/roles/authority-manager.md` relative to the filesystem location of this loaded `SKILL.md`, never from the current working directory or target repository. This prompt is packaged with the skill. If it is missing there, report its exact relative path and continue in chat when possible. Dispatch one Antigravity subagent with that bundled role prompt. Keep the consultation active across chat turns. Ask about constraints and unresolved choices, then assess alternatives, dependencies, critical path, failure recovery, staffing, and validation evidence. Incorporate answers and continue until the President asks to finalize.

All bundled workflow references are available beside this skill under `references/`.

At finalization, create one Markdown advice report in `.lx-congress/records/` only after explicit Presidential authorization for file creation; otherwise keep it in chat. Include the request, questions and answers, strategy, decomposition, ownership, risks, and sequencing. Advisory only: do not spawn Developers or QA, implement, or change workflow state. If Antigravity subagents are unavailable, report that limitation without simulating the role.
