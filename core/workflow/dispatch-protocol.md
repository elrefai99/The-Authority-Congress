# Dispatch protocol: what the orchestrator sends each agent

Persistent file mode uses short structured tasks and paths. `RP` means `.lx-congress/records/proposals/<ID>`.

## Read-only in-memory dispatch

For read-only work, set `MODE: READ_ONLY`, omit `OUTPUT_FILE`, and include the relevant task context directly in each role's prompt. Each role returns its finding or review in its response. Keep each report distinct in the conversation. Do not create files, require paths to reports, run file-based checks or tallies, or pause because records are absent. Count votes from returned decisions and preserve dissent in the conversation. Persistent records are allowed only after the President explicitly authorizes file creation; stage progression approval by `start` does not grant file authorization.

Show every report as Markdown in chat. Any stage may ask the President clarifying questions; show them in chat and wait for answers before finalizing that stage. In every Congress round, each assigned member asks exactly two distinct, task-specific, challenging questions. Record them as `QUESTION 1:` and `QUESTION 2:`. Run `lx.mjs check --questions --dir <dir> --expect <agents> --context-file <plan-or-idea>` and improve every invalid pair before analysis. The check rejects missing, generic, shallow, overlapping, or context-free questions. Show all questions grouped by role and wait for the President's answers before analysis. Keep agent analyses private from other agents by default. Before any agent sees or reviews another agent's report, show the reports to the President and ask for explicit approval; wait for `start`. If approval is denied, skip cross-review and preserve independent decisions. If approved, agents challenge evidence, assumptions, failure paths, and the strongest alternative, then discuss disagreements and submit separate votes; never replace independent votes with simulated consensus. Synthesize facts, assumptions, unknowns, options, trade-offs, and dissent. Ask targeted follow-up questions when answers could change scope or the recommendation. Present a draft plan to the President for discussion before voting; incorporate corrections, then request separate votes. A passing Congress vote sends the consolidated plan to Shoura. When Shoura approves, The Authority Manager creates the full execution plan with ordered steps, dependencies, ownership, deliverables, acceptance criteria, and QA requirements before developer work starts. For persistent workflows, state snapshots include the questions and answers, discussion, bundled role prompts, all plan and agent reports available to that stage, and individual votes plus totals.

Before sharing any agent's report or draft with another agent in any stage, ask the President first and wait for explicit `start`. This includes Congress cross-review, Authority integration, and QA review of developer reports. A stage may proceed using independent reports without peer visibility.

The question gate checks count, wording patterns, task-term overlap, and common challenge cues. Treat it as a revision aid only; it cannot guarantee depth, relevance, or genuine challenge.

## Stage handoff gates

Before each new governance stage, finish and display the completed stage report in chat. Ask “May I move to <next stage>? Reply `start` to approve.” Do not execute a state transition or dispatch the next stage until the President replies exactly `start`. Any other reply means stay in the current state. After `start`, transition state and pass its exact `.md` snapshot as a required input to the next stage:

- Congress pass to Shoura: Congress snapshot and approved proposal.
- Shoura approval to The Authority: Shoura snapshot and approved plan.
- Shoura rejection or revision to Congress: Shoura snapshot and revised plan.

For read-only work, pass the exact Markdown report in chat. Do not create project files.
Before the first dispatch, save the President's initial request verbatim with `lx.mjs report <ID> --kind idea --body-file <file|->`. Before each persistent dispatch, write a `dispatch` report with `lx.mjs report <ID> --kind dispatch --stage <stage> --round <round> --agents <role> --refs <input-paths> --body-file <file|->`. Its body must preserve the exact task message, bundled role prompt, and full contents of every input sent. This creates a per-agent dispatch record included in the next state snapshot. Read-only standalone dispatch remains in chat.


In file paths `<agent>` is the role id without the `lx-` prefix (for example `software-architect.md`); `lx.mjs check` and `lx.mjs tally` look for exactly those names. Developer files are named by task ID.

Common fields: `MODE`, `PROPOSAL_ID`, `OUTPUT_FILE`, `INPUTS` (paths), `FOCUS` (one or two lines). The agent's own prompt defines its role and output contract.

## Congress
| Step | Agents (parallel) | MODE | INPUTS | OUTPUT_FILE |
|---|---|---|---|---|
| Questions | panel, exactly 2 per agent, every round | ASK | task and President context | `.../questions/<agent>.md` |
| Round A | panel | ANALYZE | President's answers and `RP/proposal-v<N>.md` or `RP/idea.md` for v1 | `RP/congress/round-<RR>/analysis/<agent>.md` |
| Round B | panel, only after President approval | CHALLENGE | other agents' Round A files, by path | `.../challenge/<agent>.md` |
| Revision | panel | REVISE | `RP/shoura/review-<RR>.md` objections for the agent's domain, changed sections, current plan path | `.../revise/<agent>.md` |
| Vote | panel | VOTE | consolidated plan path | `.../vote/<agent>.md` |

The orchestrator presents the ten questions in chat and waits for the President's answers. Each member then analyzes independently. Before Round B, show the reports and ask whether Congress may cross-review them; wait for `start`. Without approval, skip Round B. The orchestrator consolidates allowed inputs into `proposal-v<N>.md` from `templates/proposal.md`, maps every finding ID in the disposition table, resolves follow-up questions with the President, then requests separate votes.

## Shoura
| Step | Agents (parallel) | MODE | INPUTS | OUTPUT_FILE |
|---|---|---|---|---|
| Review | panel | REVIEW | plan path only | `RP/shoura/review-<RR>/<agent>.md` |
| After revision | affected reviewers + security-reviewer | RE-REVIEW | new plan path, prior review file path, the reviewer's objection IDs, revision report path | same pattern |

## Authority
| Step | Agent | MODE | INPUTS | OUTPUT_FILE |
|---|---|---|---|---|
| Plan | authority-manager | PLAN | approved plan path, repo | `RP/authority/execution-plan-draft.md` and `RP/authority/ownership.json` |
| Develop | exactly 4 separate developer instances in full workflow (parallel when ownership is disjoint) | n/a | one distinct task each, `RP/authority/ownership.json` row, plan path, execution plan path | `RP/authority/tasks/<TASK-ID>.md` |
| Integrate | authority-manager | INTEGRATION_REVIEW | developer report paths | `RP/authority/integration-<NN>.md` |
| QA | qa-engineer | n/a | plan path, acceptance criteria, developer report paths, `LOG_DIR=RP/authority/qa/logs-<NN>` | `RP/authority/qa/qa-<NN>.md` |
| Fix | developer (per defect owner) | n/a | defect lines, task ownership | `RP/authority/tasks/<TASK-ID>-fix-<NN>.md` |
| Final review | authority-manager | FINAL_REVIEW | final diff scope, QA file | `RP/authority/final-review.md` |
| Delivery | authority-manager | DELIVERY_REPORT | progress, QA, review paths, template path | `RP/authority/delivery-draft.md` |

Draft files written by agents are inputs. The stamped, numbered reports (`lx.mjs report`) are what the orchestrator writes from them so timestamps and numbering are real.

## After each fan-out
1. Wait for every dispatched agent to report back; do nothing dependent meanwhile.
2. `lx.mjs check --dir <dir> --expect <agents> --decision <values>` (for persistent QA use `lx.mjs check <qa-report> --qa --id <ID>`). QA PASS requires recorded acceptance criteria all marked PASS with evidence, at least one command, and every recorded command to exit 0 with existing log evidence. Any failed, missing, or invalid mandatory check keeps the result FAIL; a passing command cannot mask another failure. A missing or invalid file means that agent did not complete: record it, retry once, then escalate to the President.
3. Before voting, list every major objection ID. Each vote file must contain explicit reasoning in `JUSTIFICATION:`, supporting facts in `EVIDENCE:`, a verifiable `EVIDENCE_REF:`, and `OBJECTIONS_ADDRESSED:` listing all IDs or `none`. Resolve every listed objection with `OBJECTION_RESOLUTION: <ID> - RESOLVED: <change or reason> | EVIDENCE_REF: <reference>`. Run `lx.mjs tally <ID> --panel <panel> --dir <dir> --objections <IDs|none>`. Tally rejects missing reasoning, evidence references, or resolved dispositions. Text validation cannot guarantee evidence quality.
4. Write the stamped report, then transition the state.

In the full workflow, The Authority always has six instances: one Manager, four separately spawned Developers, and one independent QA Engineer.
