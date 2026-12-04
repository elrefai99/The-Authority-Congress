# Records and audit trail

Persistent record location: `.lx-congress/records/proposals/<ID>/` in the target project. Active `$tac` workflows create records from kickoff under the President's standing authorization. Standalone read-only consultations keep reports in chat unless the President explicitly requests files.

## Read-only in-memory operation

For read-only audits, reviews, analysis, and advice, keep proposals, findings, votes, reviews, and delivery summaries in the conversation. Do not create or require `.lx-congress/records/` or any project files. Do not pause or request permission because records are unavailable. Preserve role separation, decision thresholds, revision loops, dissent, and state in the conversation. Persistent records are created only after explicit Presidential authorization.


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

After explicit Presidential authorization for file creation, persistent stage-based TAC workflows may use `lx.mjs` to create the proposal state, dispatch records, stage reports, and immutable snapshots needed for audit. A `start` reply approves only a stage handoff; it does not authorize files. In `READ_ONLY` mode, or without file authorization, keep all records in chat and do not run file-writing commands. A later transition reuses an authorized snapshot. Status is `new` on first entry to a governance group, `rereview` when that group returns, and `close` from the fifth completed review onward. Snapshot command output includes the full Markdown body for the chat. Congress questions and answers, agent reports, and vote totals are included. Never share one agent's report with another before the President explicitly approves. See [stage-snapshot.md](../../examples/stage-snapshot.md) for an example.

Rules
1. A new file for every proposal version, round, review, revision and execution milestone.
2. Never overwrite or delete history. `lx.mjs report` refuses to overwrite; the guard hook blocks agents from editing existing records.
3. Timestamps come only from `lx.mjs` (system clock, ISO 8601 with offset, timezone shown). Nobody types a timestamp by hand.
4. Every stamped report has a header: proposal id, version, stage, round, created_at, timezone, workflow status, participants, references. The body follows the matching template.
5. Preserve rejected proposals and their reasoning.
6. Findings, votes and test results are copied from the agents' files and the actual command output. Never fabricated or paraphrased into agreement.
7. Each snapshot includes the full plan, exact dispatch records, bundled role prompts, available agent reports, and each vote with total, threshold, and result.
8. The President must always be able to reconstruct the full decision history from `history.md`, state snapshots, and linked reports.
