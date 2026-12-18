# Dispatch protocol: what the orchestrator sends each agent

Persistent file mode uses short structured tasks and paths. `RP` means `.lx-congress/records/proposals/<ID>`.

## Read-only in-memory dispatch

For read-only work, set `MODE: READ_ONLY`, omit `OUTPUT_FILE`, and include the relevant task context directly in each role's prompt. Each role returns its finding or review in its response. Keep each report distinct in the conversation. Do not create files, require paths to reports, run file-based checks or tallies, or pause because records are absent. Count votes from returned decisions and preserve dissent in the conversation. Persistent records are allowed only after the President explicitly authorizes file creation; stage progression approval by `start` does not grant file authorization.

Show every report as Markdown in chat. Any stage may ask the President clarifying questions; show them in chat and wait for answers before finalizing that stage. In every Congress round, each assigned member asks exactly three distinct, task-specific, challenging questions. Record them as `QUESTION 1:` and `QUESTION 2:`, and `QUESTION 3:`. Run `lx.mjs check --questions --dir <dir> --expect <agents> --context-file <plan-or-idea>` and improve every invalid pair before analysis. The check rejects missing, generic, shallow, overlapping, or context-free questions. Show all questions grouped by role and wait for the President's answers before analysis. Keep agent analyses private from other agents by default. Before any agent sees or reviews another agent's report, show the reports to the President and ask for explicit approval; wait for `start`. If approval is denied, skip cross-review and preserve independent decisions. If approved, agents challenge evidence, assumptions, failure paths, and the strongest alternative, then discuss disagreements and submit separate votes; never replace independent votes with simulated consensus. Synthesize facts, assumptions, unknowns, options, trade-offs, and dissent. Ask targeted follow-up questions when answers could change scope or the recommendation. Present a draft plan to the President for discussion before voting; incorporate corrections, then request separate votes. A passing Congress vote sends the consolidated plan to Shoura. When Shoura approves, The Authority Manager creates the full execution plan with ordered steps, dependencies, ownership, deliverables, acceptance criteria, and QA requirements before developer work starts. For persistent workflows, state snapshots include the questions and answers, discussion, bundled role prompts, all plan and agent reports available to that stage, and individual votes plus totals.

Before sharing any agent's report or draft with another agent in any stage, ask the President first and wait for explicit `start`. This includes Congress cross-review, Authority integration, and QA review of developer reports. A stage may proceed using independent reports without peer visibility.

The question gate checks count, wording patterns, task-term overlap, and common challenge cues. Treat it as a revision aid only; it cannot guarantee depth, relevance, or genuine challenge.

## Stage handoff gates

Before each new governance stage, finish and display the completed stage report in chat. Ask “May I move to <next stage>? Reply `start` to approve.” Do not execute a state transition or dispatch the next stage until the President replies exactly `start`. Any other reply means stay in the current state. After `start`, transition state and pass its exact `.md` snapshot as a required input to the next stage:

- Congress pass to Shoura: Congress snapshot and approved proposal.
- Shoura approval to The Authority: Shoura snapshot and approved plan.
- Shoura return for revision to Congress: Shoura snapshot and objection records. An outright Shoura rejection stops the workflow unless the President explicitly overrides it.

For read-only work, pass the exact Markdown report in chat. Do not create project files.
Before the first dispatch, save the President's initial request verbatim with `lx.mjs report <ID> --kind idea --body-file <file|->`. Before each persistent dispatch, write a `dispatch` report with `lx.mjs report <ID> --kind dispatch --stage <stage> --round <round> --agents <role> --refs <input-paths> --body-file <file|->`. Its body must preserve the exact task message, bundled role prompt, and full contents of every input sent. This creates a per-agent dispatch record included in the next state snapshot. Read-only standalone dispatch remains in chat.


In file paths `<agent>` is the role id without the `lx-` prefix (for example `software-architect.md`); `lx.mjs check` and `lx.mjs tally` look for exactly those names. Developer files are named by task ID.

Common fields: `MODE`, `PROPOSAL_ID`, `OUTPUT_FILE`, `INPUTS` (paths), `FOCUS` (one or two lines). The agent's own prompt defines its role and output contract.

## Congress
| Step | Agents (parallel) | MODE | INPUTS | OUTPUT_FILE |
|---|---|---|---|---|
| Questions | assigned panel, exactly 3 per agent, every round | ASK | task and President context | `.../questions/<agent>.md` |
| Round A | panel | ANALYZE | President's answers and `RP/proposal-v<N>.md` or `RP/idea.md` for v1 | `RP/congress/round-<RR>/analysis/<agent>.md` |
| Round B | panel, only after President approval | CHALLENGE | other agents' Round A files, by path | `.../challenge/<agent>.md` |
| Revision | panel | REVISE | `RP/shoura/review-<RR>.md` objections for the agent's domain, changed sections, current plan path | `.../revise/<agent>.md` |
| Vote | panel | VOTE | consolidated plan path | `.../vote/<agent>.md` |

The orchestrator presents the ten questions in chat and waits for the President's answers. Each member then analyzes independently. Before Round B, show the reports and ask whether Congress may cross-review them; wait for `start`. Without approval, skip Round B. The orchestrator consolidates allowed inputs into `proposal-v<N>.md` from `templates/proposal.md`, maps every finding ID in the disposition table, resolves follow-up questions with the President, then requests separate votes.

For persistent Congress questions, analysis, and voting, open the panel round, issue signed role sessions from the President's interactive console with `lx.mjs session <ID> issue --panel congress|shoura`, and pass each returned token privately to its matching role. Include `--token <TOKEN>` with `questions` and `analysis`; include `AGENT_TOKEN: <TOKEN>` in its ballot. A request without its matching token is invalid. Tokens expire with their proposal version and round and cannot be reused for another role. This verifies runtime-issued role credentials; it does not prove the host's agent identity or isolate agents from the host account.

## Shoura
| Step | Agents (parallel) | MODE | INPUTS | OUTPUT_FILE |
|---|---|---|---|---|
| Review | panel | REVIEW | original idea, current proposal, Congress stage snapshot, discussion and challenge records, amendments, evidence, objections, vote files, and tally | `RP/shoura/review-<RR>/<agent>.md` |
| After revision | affected reviewers + security-reviewer | RE-REVIEW | all Review inputs for the new version, prior review, objection records and resolutions, revision report | same pattern |

## Authority
| Step | Agent | MODE | INPUTS | OUTPUT_FILE |
|---|---|---|---|---|
| Plan | authority-manager | PLAN | approved plan path, repo | `RP/authority/execution-plan-draft.md` and `RP/authority/ownership.json` |
| Develop | `developer-1`, `developer-2`, `developer-3`, `developer-4` | n/a | one distinct task each, `RP/authority/ownership.json` row, plan path, execution plan path | `RP/authority/tasks/<TASK-ID>.md` |
| Integrate | authority-manager | INTEGRATION_REVIEW | developer report paths | `RP/authority/integration-<NN>.md` |
| QA | qa-engineer | n/a | approved plan version, acceptance criteria, implementation diff, developer report paths; run checks through `lx.mjs run <ID> --command <program> --args <JSON-array>` | `RP/authority/qa/qa-<NN>.md` |
| Fix | developer (per defect owner) | n/a | defect lines, task ownership | `RP/authority/tasks/<TASK-ID>-fix-<NN>.md` |
| Final review | authority-manager | FINAL_REVIEW | final diff scope, QA file | `RP/authority/final-review.md` |
| Delivery | authority-manager | DELIVERY_REPORT | progress, QA, review paths, template path | `RP/authority/delivery-draft.md` |

The Authority Manager registers one task for each Developer selected by the tier, including unique file ownership. The assigned Developer starts and completes only their task; completion sets `READY_FOR_QA`, not approval. QA runs allowlisted tests through `lx.mjs run <ID> --actor qa-engineer --task <TASK-ID>` and verifies each task with `lx.mjs task <ID> verify <TASK-ID> --actor qa-engineer --execution <QA-EXECUTION-ID>`. Failed tasks support two retries, then require Presidential review.

Draft files written by agents are inputs. The stamped, numbered reports (`lx.mjs report`) are what the orchestrator writes from them so timestamps and numbering are real.

## After each fan-out
1. Wait for every dispatched agent to report back; do nothing dependent meanwhile.
2. `lx.mjs check --dir <dir> --expect <agents> --decision <values>` (for persistent QA use `lx.mjs check <qa-report> --qa --id <ID>`). QA reports are retained at `authority/qa/report-<n>.md`. QA PASS requires every criterion to cite a verified execution ID. Every command must match a runtime execution record with exit code 0 and a valid digest. A failed, missing, or invalid run keeps the result FAIL. A missing or invalid agent report means the agent did not complete: record it, retry once, then escalate to the President.
3. Read the structured objection records from runtime state. Each vote must include its issued `AGENT_TOKEN`, structured reasoning, a claim in `EVIDENCE:` identical in meaning and wording to its exact `EVIDENCE_QUOTE: "<excerpt>"`, `EVIDENCE_REF: <file#heading>`, and `OBJECTIONS_ADDRESSED:` listing every recorded ID or `none`. Each objection disposition must match its runtime status and include its claim, reference, and exact quote. Run `lx.mjs tally <ID> --panel <panel> --dir <dir> --objections <IDs|none>`. Tally verifies source retrieval, exact quote, claim equality, and direct decision polarity. This does not establish truth or broader semantic entailment.
4. Write the stamped report, then transition the state.

In the full workflow, The Authority has six instances: one Manager, four separately spawned Developers, and one independent QA Engineer. Reduced tiers use the smaller trusted roster and still require independent QA.
