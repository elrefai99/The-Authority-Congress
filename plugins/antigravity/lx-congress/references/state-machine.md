# Workflow state machine

For read-only in-memory work, track proposal version, workflow state, votes, and decisions in the conversation. Do not run state or override commands, create project files, or pause because records are unavailable. Persistent state and snapshots require explicit Presidential authorization for file creation. A `start` reply authorizes only the pending stage handoff.

Persistent mode stores state in `.lx-congress/records/proposals/<ID>/state.json`. At the end of every stage, run `lx.mjs snapshot <ID> --next <STATE>` before asking to advance when the next state is known. This writes an immutable `states/*.md` snapshot for the current stage and prints its full Markdown. The snapshot carries the UUIDv7 task ID, ended state, full plan, dispatch records, agent prompts and reports, questions and answers, and vote records. A later state transition reuses that snapshot rather than making a duplicate. Transitions without a prior stage snapshot still create one.

At each handoff, write and show the completed `.md` snapshot first. Ask the President to approve the next stage. Do not transition or let the next stage read the snapshot until the President replies exactly `start`. Any other reply keeps the workflow in its current state. Before any agent sees or reviews another agent's report, ask the President and wait for explicit `start`.

```text
DRAFT -> CONGRESS_DELIBERATION -> CONGRESS_VOTING
CONGRESS_VOTING -> CONGRESS_REJECTED            (fewer than threshold approvals; returns to the President)
CONGRESS_VOTING -> SHOURA_REVIEW                (threshold met)
CONGRESS_REJECTED -> CONGRESS_DELIBERATION      (President orders a revision round)
SHOURA_REVIEW -> SHOURA_VOTING -> SHOURA_APPROVED | SHOURA_REJECTED
SHOURA_REJECTED -> REVISION_REQUIRED -> CONGRESS_DELIBERATION   (mandatory loop, new plan version)
SHOURA_APPROVED -> AUTHORITY -> QA_VALIDATION
QA_VALIDATION -> AUTHORITY_REVIEW | QA_FAILED
QA_FAILED -> AUTHORITY                          (defects assigned, fixed, re-tested)
AUTHORITY_REVIEW -> PRESIDENT_ACCEPTANCE | AUTHORITY
PRESIDENT_ACCEPTANCE -> COMPLETED | PRESIDENT_REJECTED | AUTHORITY | QA_VALIDATION
PRESIDENT_REJECTED -> EXECUTION_CANCELLED
Any non-terminal -> EXECUTION_PAUSED (resumes only to the state it left) | EXECUTION_CANCELLED
```

Simple tier only: `DRAFT -> AUTHORITY` is allowed (lightweight workflow confirmed by the President at classification; this is not an override).

Everything else (skipping Congress or Shoura, authorizing the Authority directly, restarting a stage, approving a rejected proposal, rejecting an approved one) is a `PRESIDENTIAL_OVERRIDE`: use `lx.mjs override`, which records it in `presidential/decisions.md` and logs the path through `PRESIDENTIAL_OVERRIDE` to the target state.

`COMPLETED` is reached only after the President answers ACCEPT.

Runtime transitions enforce decision integrity: Congress and Shoura can advance only from a complete passing tally; rejection or revision requires a complete non-passing tally. `QA_VALIDATION` can advance only from a recorded QA result matching the target state. Record persistent QA results with `lx.mjs check <qa-report> --qa --id <ID>`. `COMPLETED` requires `--acceptance ACCEPT` after the President accepts delivery. Presidential override remains the explicit bypass and is recorded separately.
