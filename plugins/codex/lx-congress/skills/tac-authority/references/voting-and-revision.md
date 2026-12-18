# Voting and the mandatory revision loop

## Voting
- Simple uses 3 Congress members (2 approvals), 2 unanimous Shoura members, and 1 Developer. Medium uses 4 (3 approvals), 3 unanimous Shoura members, and 2 Developers. Full uses 5 (3 approvals), 4 unanimous Shoura members, and 4 Developers. Callers cannot provide panel membership or thresholds.
- Congress votes: `APPROVE`, `REJECT`, `ABSTAIN`, `UNANSWERED`, or `FAILED_TO_RUN`. Shoura supports the same states plus `REQUEST_REVISION`. Votes need `EVIDENCE_CLASSIFICATION: VERIFIED_FACT|UNVERIFIED_ASSUMPTION|TECHNICAL_OPINION|RECOMMENDATION|RISK`, explicit reasoning in `JUSTIFICATION:`, `EVIDENCE:`, `EVIDENCE_REF: <file#heading>`, and `EVIDENCE_QUOTE: "<exact excerpt>"`. The runtime retrieves the section, checks the quote and lexical relevance, and reports semantic correctness as `UNVERIFIED`.
- Shoura decisions: `APPROVE`, `REQUEST_REVISION`, `REJECT`. Only `APPROVE` counts toward the threshold. Each decision needs the same reasoning and evidence fields, plus an explicit objection disposition.
- Record objections with `lx.mjs objection <ID> open --by <role> --text <specific objection> --ref <existing evidence> --severity critical|major|minor --type security|data-loss|other`. Caller-supplied blocker text does not affect the tally. An open critical objection blocks Shoura approval until resolution.
- Tallies come from `lx.mjs tally`, which reads the agents' own files. Never tally from paraphrased replies. A missing or malformed file is `INCOMPLETE`, never an approval: retry that agent once, then escalate to the President with the failure recorded.
- Run tally with the exact objection IDs recorded by the runtime: `--objections <IDs|none>`. The runtime rejects missing, extra, stale, or unresolvable objections. Each vote must include `OBJECTION_RESOLUTION: <ID> - RESOLVED: <claim> | EVIDENCE_REF: <file#heading> | EVIDENCE_QUOTE: "<exact excerpt>"`. A passing count cannot override an open critical Shoura objection.
- Vote files require a runtime signed, proposal and round scoped, single use role session. Issue it from an interactive console with `lx.mjs session <ID> issue --panel congress|shoura`; include the returned token only in that agent's ballot. This authenticates possession of an orchestrator issued role token, not the host's underlying agent identity. Preserve that host limitation in reports.
- `lx.mjs override` needs an interactive console confirmation. It records the decision, but does not authenticate a human beyond the local host session.

## Revision loop (Shoura -> Congress, never Shoura -> Authority)
1. Shoura records each objection through `lx.mjs objection`; the runtime assigns the ID and tracks OPEN or RESOLVED status. A majority may APPROVE, RETURN_FOR_REVISION, or REJECT.
2. For RETURN_FOR_REVISION only: transition to `SHOURA_RETURNED`, then `REVISION_REQUIRED`, then `CONGRESS_DELIBERATION`. `SHOURA_REJECTED` has no execution or revision path without an explicit Presidential override.
3. Open `round <id> revision` and `round <id> congress`.
4. Congress agents run in **REVISE** mode, in parallel. Each receives only: the objection list for its domain, the changed or disputed plan sections, and the path of the current plan. Not the whole history.
5. The orchestrator merges answers into plan v(N+1) using `templates/proposal.md`, including the finding disposition table and the "changes from previous version" section.
6. The revision report maps every objection to a resolution. An objection without a resolution or an explicit reasoned refusal blocks the next step. Never resubmit an unchanged plan.
7. Congress votes again (VOTE mode, parallel). Fewer than threshold: back to the President (`CONGRESS_REJECTED`). Otherwise Shoura re-reviews.
8. Shoura re-review rule: reviewers whose objections touched changed sections re-run in RE-REVIEW mode; the Security Reviewer always re-runs. A reviewer's earlier approval is reused only when the changed sections are provably outside its dependency map (listed in the revision report). Any material change invalidates an approval it touches.
9. Repeat until Shoura approves or the President intervenes. No round limit.

Preserve every version and report. Increment proposal version on each consolidated plan and the review round on each Shoura review. Link each report to the previous one in `references`.
