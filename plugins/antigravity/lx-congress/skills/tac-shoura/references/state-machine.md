# Workflow state machine

For read-only in-memory work, track proposal version, workflow state, votes, and decisions in the conversation. Do not run state or override commands, create project files, or pause because records are unavailable. Persistent state and snapshots require explicit Presidential authorization for file creation. A `start` reply authorizes only the pending stage handoff.

Persistent mode stores state in `.lx-congress/records/proposals/<ID>/state.json`. At the end of every stage, run `lx.mjs snapshot <ID> --next <STATE>` before asking to advance when the next state is known. This writes an immutable `states/*.md` snapshot for the current stage and prints its full Markdown. The snapshot carries the UUIDv7 task ID, ended state, full plan, dispatch records, agent prompts and reports, questions and answers, vote records, Authority task statuses, and execution record IDs and digests. A later state transition reuses that snapshot rather than making a duplicate. Transitions without a prior stage snapshot still create one.

At each handoff, write and show the completed `.md` snapshot first. Ask the President to approve the next stage. Do not transition or let the next stage read the snapshot until the President replies exactly `start`. Any other reply keeps the workflow in its current state. Before any agent sees or reviews another agent's report, ask the President and wait for explicit `start`.

```text
DRAFT -> CONGRESS_DELIBERATION -> CONGRESS_VOTING
CONGRESS_VOTING -> CONGRESS_REJECTED            (fewer than threshold approvals; returns to the President)
CONGRESS_VOTING -> SHOURA_REVIEW                (threshold met)
CONGRESS_REJECTED -> CONGRESS_DELIBERATION      (President orders a revision round)
SHOURA_REVIEW -> SHOURA_VOTING -> SHOURA_APPROVED | SHOURA_RETURNED | SHOURA_REJECTED
SHOURA_RETURNED -> REVISION_REQUIRED -> CONGRESS_DELIBERATION   (mandatory loop, new plan version)
SHOURA_APPROVED -> AUTHORITY -> QA_VALIDATION
QA_VALIDATION -> AUTHORITY_REVIEW | QA_FAILED
QA_FAILED -> AUTHORITY                          (defects assigned, fixed, re-tested)
AUTHORITY_REVIEW -> PRESIDENT_ACCEPTANCE | AUTHORITY
PRESIDENT_ACCEPTANCE -> COMPLETED | PRESIDENT_REJECTED | AUTHORITY | QA_VALIDATION
PRESIDENT_REJECTED -> EXECUTION_CANCELLED
Any non-terminal -> EXECUTION_PAUSED (resumes only to the state it left) | EXECUTION_CANCELLED
```

Every tier uses Congress, Shoura, and The Authority. Simple tier uses one fixed member in each council. No tier may move directly from `DRAFT` to execution.

`lx.mjs override` requires an interactive console confirmation. The runtime does not accept caller-supplied names or environment variables as proof of Presidential identity. Local host access remains outside TAC's trust boundary.

`COMPLETED` requires the President to type `PRESIDENT ACCEPTS DELIVERY <ID>` in the interactive console. A caller-supplied name or `--acceptance` flag is not proof of consent.

Runtime transitions require a current proposal version, the expected council round, and a complete tally bound to the bundled governance version. `QA_VALIDATION` can advance only from a recorded QA result for the current proposal. Run commands through `lx.mjs run <ID> --command <program> [--args JSON-array]`; it captures stdout, stderr, exit code, command metadata, and a SHA-256 digest. `lx.mjs check <qa-report> --qa --id <ID>` accepts only matching execution records. This detects fabricated reports and accidental edits, but local JavaScript cannot defend against an attacker who can rewrite the project and runtime state.
