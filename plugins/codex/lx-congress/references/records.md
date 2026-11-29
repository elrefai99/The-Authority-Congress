# Records and audit trail

Location: `.lx-congress/records/proposals/<ID>/` in the target project (not in the skill directory, so records stay with the repository they describe).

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
```

Rules
1. A new file for every proposal version, round, review, revision and execution milestone.
2. Never overwrite or delete history. `lx.mjs report` refuses to overwrite; the guard hook blocks agents from editing existing records.
3. Timestamps come only from `lx.mjs` (system clock, ISO 8601 with offset, timezone shown). Nobody types a timestamp by hand.
4. Every stamped report has a header: proposal id, version, stage, round, created_at, timezone, workflow status, participants, references. The body follows the matching template.
5. Preserve rejected proposals and their reasoning.
6. Findings, votes and test results are copied from the agents' files and the actual command output. Never fabricated or paraphrased into agreement.
7. The President must always be able to reconstruct the full decision history from `history.md` plus the linked reports.
