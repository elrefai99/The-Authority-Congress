# Voting and the mandatory revision loop

## Voting
- Panels come from `state.json` (`panels.congress`, `panels.shoura`). Threshold = floor(n/2) + 1: 3 of 5 for the full Congress, 3 of 4 for the full Shoura, 2 of 3 and 2 of 2 for Medium tier panels.
- Congress votes: `APPROVE` or `REJECT`, each with explicit reasoning in `JUSTIFICATION:`, supporting facts in `EVIDENCE:`, a verifiable `EVIDENCE_REF:`, and `OBJECTIONS_ADDRESSED:` listing each major objection ID or `none`.
- Shoura decisions: `APPROVE`, `REQUEST_REVISION`, `REJECT`. Only `APPROVE` counts toward the threshold. Each decision needs the same reasoning and evidence fields, plus an explicit objection disposition.
- A line `BLOCKER[security]:` or `BLOCKER[data-loss]:` in any Shoura file blocks automatic approval regardless of count (`lx.mjs tally` returns `BLOCKED`).
- Tallies come from `lx.mjs tally`, which reads the agents' own files. Never tally from paraphrased replies. A missing or malformed file is `INCOMPLETE`, never an approval: retry that agent once, then escalate to the President with the failure recorded.
- Run tally with the complete major objection list: `--objections <IDs|none>`. Each listed objection needs `OBJECTION_RESOLUTION: <ID> - RESOLVED: <change or reason> | EVIDENCE_REF: <reference>`. Missing reasoning, references, or resolved dispositions make the tally `INCOMPLETE`. A passing count cannot override an unresolved objection or a Shoura critical blocker. Runtime text checks cannot prove evidence is true or reasoning is sound.
- The President can override any result (`lx.mjs override`).

## Revision loop (Shoura -> Congress, never Shoura -> Authority)
1. Shoura report lists every objection with an ID (`AR-02`, `SR-01`, ...) and every blocker. Preserve the complete major objection IDs for the next Congress tally.
2. `lx.mjs state ... --to SHOURA_REJECTED`, then `REVISION_REQUIRED`, then `CONGRESS_DELIBERATION`.
3. Open `round <id> revision` and `round <id> congress`.
4. Congress agents run in **REVISE** mode, in parallel. Each receives only: the objection list for its domain, the changed or disputed plan sections, and the path of the current plan. Not the whole history.
5. The orchestrator merges answers into plan v(N+1) using `templates/proposal.md`, including the finding disposition table and the "changes from previous version" section.
6. The revision report maps every objection to a resolution. An objection without a resolution or an explicit reasoned refusal blocks the next step. Never resubmit an unchanged plan.
7. Congress votes again (VOTE mode, parallel). Fewer than threshold: back to the President (`CONGRESS_REJECTED`). Otherwise Shoura re-reviews.
8. Shoura re-review rule: reviewers whose objections touched changed sections re-run in RE-REVIEW mode; the Security Reviewer always re-runs. A reviewer's earlier approval is reused only when the changed sections are provably outside its dependency map (listed in the revision report). Any material change invalidates an approval it touches.
9. Repeat until Shoura approves or the President intervenes. No round limit.

Preserve every version and report. Increment proposal version on each consolidated plan and the review round on each Shoura review. Link each report to the previous one in `references`.
