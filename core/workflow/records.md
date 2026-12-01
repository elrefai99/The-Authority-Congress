# Records and audit trail

Persistent record location: `.lx-congress/records/proposals/<ID>/` in the target project. This location is optional and is used only after the President explicitly authorizes file creation.

## Read-only in-memory operation

For read-only audits, reviews, analysis, and advice, keep proposals, findings, votes, reviews, and delivery summaries in the conversation. Do not create or require `.lx-congress/records/` or any project files. Do not pause or request permission because records are unavailable. Preserve role separation, decision thresholds, revision loops, dissent, and state in the conversation. Persistent records are created only after explicit Presidential authorization.


```text
idea.md                       the President's request, as given
proposal-v1.md ...            consolidated plans (never overwritten)
congress/round-01.md          stamped round report
congress/round-01/{analysis,challenge,revise,vote}/<agent>.md   raw agent files
shoura/review-01.md           stamped review report
shoura/review-01/<agent>.md
revisions/revision-01.md      objection resolution matrix
authority/execution-plan.md, ownership.json, tasks/, progress-01.md, qa/logs/, qa-report.md, delivery-report.md
presidential/decisions.md     every PRESIDENTIAL_OVERRIDE, append-only
state.json                    current state, counters, panels
history.md                    chronological decision history, append-only
states/*.md                  full stage-end snapshots with UUIDv7 task ID, plan, role prompts and reports, votes, tasks, and execution references
dispatches/*.md              exact persistent task, role prompt, and input content sent to each agent
```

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
