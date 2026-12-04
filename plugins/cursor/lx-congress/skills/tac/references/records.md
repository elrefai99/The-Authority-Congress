# Records and audit trail

Persistent record location: `.lx-congress/records/proposals/<ID>/` in the target project. Active `$tac` workflows create records from kickoff under the President's standing authorization. Standalone read-only consultations keep reports in chat unless the President explicitly requests files.

When a request is about TAC itself, treat TAC as a standalone project with optional Leoxy integration and limited, safe experiments. Infer scope from the request; do not ask the President to choose a path when intent is clear. If the command runner or `lx.mjs new` fails, report the recording failure once and continue the active workflow in chat with explicit in-memory state. Do not retry through `init`, request a different project path, or downgrade to a lighter consultation solely because recording failed. Never claim in-memory state was persisted.

## Read-only in-memory operation

For active `$tac` conversations, create `idea.md`, `state.json`, and `history.md` at kickoff under the President's standing authorization, including read-only analysis. Keep analysis reports in chat unless file reports are requested. Standalone consultations outside `$tac` remain in chat unless the President requests files. Preserve role separation, decision thresholds, revision loops, dissent, and state.


```text
congress/
  rounds/round-<n>.md          round record, decisions, and appended council report
  agents/<agent-id>/round-<n>.md
shoura/
  rounds/round-<n>.md          round event record
  agents/<agent-id>/round-<n>.md
  reviews/review-<n>.md        Shoura review report
report/
  proposal-v<n>.md
  authority-delivery-v<n>.md
  final-review-v<n>.md
plan/plan-<n>.md
authority/
  manager/task-<n>.md          assignment and manager task record
  developers/<developer-id>/task-<n>.md
  qa/report-<n>.md
execution/<execution-id>.json captured command, output, result, and digest
presidential/decisions.md      every override and blocked attempt, append-only
state.json                     canonical current workflow state
history.md                     chronological decisions and execution references, append-only
```

The structure above is relative to `.lx-congress/records/proposals/<ID>/`. `state.json` remains the canonical source for workflow state and task status. Required Markdown reports preserve agent findings and provide the readable audit trail; execution JSON is the evidence source for captured command results. Round event records and presidential decisions remain supporting records. Do not create a second copy of any report when it already exists at its canonical path.

Active `$tac` workflows use `lx.mjs` to create proposal state, dispatch records, stage reports, and immutable snapshots from kickoff. A `start` reply approves only a stage handoff. A later transition reuses the existing snapshot. Status is `new` on first stage visit, `rereview` on return, and `close` from the fifth completed review onward. Snapshot command output includes the full Markdown body for the chat. Congress questions and answers, agent reports, and vote totals are included. Never share one agent's report with another before the President explicitly approves. Standalone consultations remain in chat unless file creation is requested. See [stage-snapshot.md](../../examples/stage-snapshot.md) for an example.

Rules
1. A new file for every proposal version, round, review, revision and execution milestone.
2. Never overwrite or delete history. `lx.mjs report` refuses to overwrite; the guard hook blocks agents from editing existing records.
3. Timestamps come only from `lx.mjs` (system clock, ISO 8601 with offset, timezone shown). Nobody types a timestamp by hand.
4. Every stamped report has a header: proposal id, version, stage, round, created_at, timezone, workflow status, participants, references. The body follows the matching template.
5. Preserve rejected proposals and their reasoning.
6. Findings, votes and test results are copied from the agents' files and the actual command output. Never fabricated or paraphrased into agreement.
7. Each snapshot includes the full plan, exact dispatch records, bundled role prompts, available agent reports, and each vote with total, threshold, and result.
8. The President must always be able to reconstruct the full decision history from `history.md`, state snapshots, and linked reports.
