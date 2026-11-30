# Workflow state machine

For read-only in-memory work, track proposal version, workflow state, votes, and decisions in the conversation. Do not run state or override commands, create project files, or pause because records are unavailable. Persist state only after explicit Presidential authorization for file creation.

Persistent mode stores state in `.lx-congress/records/proposals/<ID>/state.json` and changes it through `lx.mjs state` or `lx.mjs override`. Every transition appends to `history.md` and writes an immutable `states/*.md` snapshot. Each snapshot carries the UUIDv7 task ID, ended state, full plan, exact dispatch records, agent reports, and vote records; its Markdown body is returned for display in chat.

Before changing to any new governance stage, show the completed stage report and ask the President to approve the move. Do not execute the state transition or dispatch the next stage until the President replies exactly `start`; any other reply keeps the workflow in its current state. After approval, the transition writes the `.md` snapshot, which becomes required input to the next stage. Read-only handoffs use Markdown in chat.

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
