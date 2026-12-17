const failure = (ruleId, condition, artifact, explanation, remediation, status = 'BLOCKED') => ({
  ruleId,
  condition,
  artifact,
  explanation,
  remediation,
  status,
});

export function evaluateCompliance(action, context = {}) {
  const { state, panel = {}, round = {}, artifacts = {}, tierConfig = null } = context;
  const expectedCongress = tierConfig?.congress?.length || (panel.congress?.length >= 3 ? panel.congress.length : 5);
  const expectedShoura = tierConfig?.shoura?.length || (panel.shoura?.length >= 2 ? panel.shoura.length : 4);
  const expectedDevelopers = tierConfig?.developers || 4;
  const failures = [];
  if (!state || typeof state.state !== 'string')
    failures.push(failure('CG-STATE-001', 'workflow state exists', 'state.json', 'Workflow state is missing or malformed.', 'Restore a valid persisted workflow state.', 'INVALID_STATE'));

  if (action === 'CONGRESS_ADVANCE') {
    if (artifacts.congressAuthorized !== true)
      failures.push(failure('CG-CONGRESS-008', 'Congress result is authorized for Shoura review', 'approvals.congress', 'No current Congress approval or valid presidential override authorizes Shoura review.', 'Record a valid Congress approval or override.'));
    const blockers = (state?.objections || []).filter((item) => item.status === 'OPEN' && (item.type === 'security' || (item.type === 'data-loss' && item.severity === 'critical')));
    if (blockers.length)
      failures.push(failure('CG-BLOCKER-001', 'no open critical security or data-loss blocker', 'objections', `Open critical blockers prevent progression: ${blockers.map((item) => item.id).join(', ')}.`, 'Complete a fresh Congress reassessment and independent Shoura verification.'));
  }

  if (action === 'CONGRESS_VOTE') {
    if (!artifacts.proposalExists)
      failures.push(failure('CG-CONGRESS-010', 'current Proposal integrity is valid', 'proposal-v<n>.md', 'Congress voting is blocked because the current Proposal is missing or has changed since version creation.', 'Restore the versioned Proposal artifact and its recorded digest.'));
    if (!Array.isArray(panel.congress) || panel.congress.length !== expectedCongress || panel.congress.length < 3)
      failures.push(failure('CG-CONGRESS-001', 'configured Congress members match tier policy', 'governance.json', `Congress must have ${expectedCongress} voting members for this tier.`, 'Restore the tier Congress roster.', 'INVALID_STATE'));
    for (const agent of panel.congress || []) {
      const questions = (round.questions || []).filter((item) => item.agentId === agent);
      const normalizedQuestions = new Set(questions.map((item) => item.normalizedText || item.text?.toLocaleLowerCase().replace(/\s+/g, ' ').trim()));
      if (normalizedQuestions.size !== questions.length)
        failures.push(failure('CG-CONGRESS-007', 'questions are distinct', `questions/${agent}`, `${agent} submitted duplicate questions in this round.`, 'Replace duplicates with distinct specialty questions.'));
      if (questions.length !== 3)
        failures.push(failure('CG-CONGRESS-002', 'exactly three questions per member', `questions/${agent}`, `${agent} has ${questions.length} questions in this round.`, 'Record exactly three distinct questions for this member.'));
      for (const question of questions) {
        if (!question.id || !question.roundId || !question.specialty || !question.reason || !question.affects || question.directedTo !== 'USER')
          failures.push(failure('CG-CONGRESS-003', 'question metadata is complete', `questions/${question.id || agent}`, `${agent} has a question with missing identity, specialty, reason, affected decision, or recipient.`, 'Complete required question metadata.'));
        if (question.answerStatus !== 'ANSWERED' || !question.answer?.text || question.answer?.source !== 'USER' || question.answer?.questionId !== question.id)
          failures.push(failure('CG-CONGRESS-004', 'mandatory question has a President answer', `questions/${question.id || agent}`, `${question.id || agent} has no recorded President answer.`, 'Obtain and record the President’s answer before voting.'));
      }
      const analysis = (round.analyses || []).find((item) => item.agentId === agent && item.roundId === round.id);
      if (!analysis || analysis.integrityValid !== true)
        failures.push(failure('CG-CONGRESS-005', 'independent analysis exists', `congress/analysis/${agent}`, `${agent} has no independent analysis for this round.`, 'Record the member’s analysis before voting.'));
    }
    const analysisDigests = (round.analyses || []).map((item) => item.digest).filter(Boolean);
    if (new Set(analysisDigests).size !== analysisDigests.length)
      failures.push(failure('CG-CONGRESS-009', 'independent analyses are distinct artifacts', 'congress/analysis', 'Two or more Congress members submitted identical analysis artifacts.', 'Each member must submit a separate analysis and position.'));
  }

  if (action === 'SHOURA_VOTE') {
    if (!Array.isArray(panel.shoura) || panel.shoura.length !== expectedShoura || panel.shoura.length < 2)
      failures.push(failure('CG-SHOURA-001', 'configured Shoura members match tier policy', 'governance.json', `Shoura must have ${expectedShoura} voting members for this tier.`, 'Restore the tier Shoura roster.', 'INVALID_STATE'));
    if (!artifacts.proposalExists)
      failures.push(failure('CG-SHOURA-002', 'current proposal exists', 'proposal-v<n>.md', 'Shoura cannot review a missing proposal.', 'Create the current proposal version.'));
    if (!['APPROVED', 'PRESIDENT_OVERRIDE'].includes(state?.proposalStatus))
      failures.push(failure('CG-SHOURA-006', 'proposal is authorized for Shoura', 'proposalStatus', 'The current proposal has no Congress approval or separate override.', 'Record Congress approval or a valid Presidential override.'));
    if (!artifacts.planExists)
      failures.push(failure('CG-SHOURA-003', 'detailed execution plan exists', 'plan/plan-<n>.md', 'Shoura cannot finalize without its detailed execution plan.', 'Create the required plan and acceptance criteria.'));
    if (state?.approvals?.congress?.status !== 'APPROVED' && state?.approvals?.congress?.status !== 'PRESIDENT_OVERRIDE')
      failures.push(failure('CG-SHOURA-004', 'Congress authorization exists', 'voteRecords or presidential/decisions.md', 'Congress has no passing vote or recorded override.', 'Obtain a valid Congress approval or Presidential override.'));
    if (artifacts.congressAuthorized !== true)
      failures.push(failure('CG-SHOURA-007', 'Congress authorization is backed by its vote or override record', 'approvals.congress', 'Congress authorization has no matching, current decision record.', 'Restore a valid Congress vote or recorded override.'));
    if (artifacts.finalVoteRequired && (!artifacts.latestVote || artifacts.latestVote.result !== 'PASS' || artifacts.latestVote.approved !== expectedShoura))
      failures.push(failure('CG-SHOURA-005', 'unanimous Shoura approvals exist', 'voteRecords', `Shoura requires ${expectedShoura} explicit approvals in the current round.`, 'Obtain and record all required Shoura approvals.'));
    const blockers = (state?.objections || []).filter((item) => item.status === 'OPEN' && (item.type === 'security' || (item.type === 'data-loss' && item.severity === 'critical')));
    if (blockers.length)
      failures.push(failure('CG-BLOCKER-002', 'no open critical security or data-loss blocker', 'objections', `Open critical blockers prevent Shoura finalization: ${blockers.map((item) => item.id).join(', ')}.`, 'Independently verify remediation and close each blocker.'));
  }

  if (action === 'EXECUTION') {
    const authority = state?.panels?.authority;
    if (authority?.manager !== 'authority-manager' || authority?.qa !== 'qa-engineer' || !Array.isArray(authority.developers) || authority.developers.length !== expectedDevelopers || new Set(authority.developers).size !== authority.developers.length || authority.developers.some((agent) => !/^developer-[1-4]$/.test(agent)))
      failures.push(failure('CG-AUTHORITY-001', 'Authority roster matches tier policy', 'state.json:panels.authority', 'Execution is blocked because Authority roles or ownership roster are incomplete.', 'Restore the tier Authority roster.', 'INVALID_STATE'));
    if (!artifacts.proposalExists)
      failures.push(failure('CG-EXEC-001', 'proposal exists', 'proposal-v<n>.md', 'Execution requires an existing proposal.', 'Create a proposal before execution.'));
    if (!artifacts.planExists)
      failures.push(failure('CG-EXEC-002', 'approved detailed plan exists', 'plan/plan-<n>.md', 'Execution requires an existing plan.', 'Create and approve a detailed execution plan.'));
    if (artifacts.planExists && !artifacts.planApproved)
      failures.push(failure('CG-EXEC-006', 'plan has Shoura approval or a separate override', 'approvals.shoura', 'The current plan has no recorded authorization.', 'Obtain Shoura plan approval or a valid Presidential override.'));
    if (!['APPROVED', 'PRESIDENT_OVERRIDE'].includes(state?.proposalStatus))
      failures.push(failure('CG-EXEC-007', 'proposal has explicit authorization', 'proposalStatus', 'The current proposal is not approved or explicitly overridden.', 'Obtain Congress approval or a valid Presidential override.'));
    if (!['APPROVED', 'PRESIDENT_OVERRIDE'].includes(state?.planStatus))
      failures.push(failure('CG-EXEC-008', 'plan has explicit authorization', 'planStatus', 'The current plan is not approved or explicitly overridden.', 'Obtain Shoura approval or a valid Presidential override.'));
    for (const council of ['congress', 'shoura'])
      if (!['APPROVED', 'PRESIDENT_OVERRIDE'].includes(state?.approvals?.[council]?.status) || artifacts[`${council}Authorized`] !== true)
        failures.push(failure(`CG-EXEC-00${council === 'congress' ? 3 : 4}`, `${council} authorization exists`, 'approvals', `${council} has neither approval nor a recorded override.`, `Obtain ${council} approval or a valid Presidential override.`));
    const blockers = (state?.objections || []).filter((item) => item.status === 'OPEN' && (item.type === 'security' || (item.type === 'data-loss' && item.severity === 'critical')));
    if (blockers.length)
      failures.push(failure('CG-BLOCKER-003', 'no open critical security or data-loss blocker', 'objections', `Execution is blocked by open critical blockers: ${blockers.map((item) => item.id).join(', ')}.`, 'Independently verify remediation and close each blocker.'));
    const outstanding = (state?.obligations || []).filter((item) => item.status !== 'COMPLETED');
    if (outstanding.length)
      failures.push(failure('CG-EXEC-005', 'no unresolved mandatory conditions', 'obligations', `${outstanding.length} required Council obligation(s) remain open.`, 'Complete each obligation or keep execution blocked.'));
  }

  if (action === 'FINAL_CLOSURE') {
    if (!artifacts.proposalExists || !artifacts.congressAuthorized)
      failures.push(failure('CG-CLOSE-005', 'current Proposal and Congress authorization are intact', 'proposal-v<n>.md', 'Final delivery requires an intact authorized Proposal.', 'Restore the Proposal version and its matching Congress decision.'));
    if (!artifacts.planExists || !artifacts.planApproved || !artifacts.shouraAuthorized)
      failures.push(failure('CG-CLOSE-006', 'current Plan and Shoura authorization are intact', 'plan/plan-<n>.md', 'Final delivery requires the exact authorized Plan version.', 'Restore the Plan version and its matching Shoura decision.'));
    const blockers = (state?.objections || []).filter((item) => item.status === 'OPEN' && (item.type === 'security' || (item.type === 'data-loss' && item.severity === 'critical')));
    if (blockers.length)
      failures.push(failure('CG-BLOCKER-004', 'no open critical security or data-loss blocker', 'objections', `Final delivery is blocked by open critical blockers: ${blockers.map((item) => item.id).join(', ')}.`, 'Independently verify remediation and close each blocker.'));
    if (!artifacts.historyExists)
      failures.push(failure('CG-CLOSE-001', 'execution history exists', 'history.md', 'Final closure requires execution history.', 'Record execution steps and results.'));
    if (!artifacts.shouraReviewExists)
      failures.push(failure('CG-CLOSE-002', 'independent Shoura implementation review exists', 'report/final-review-v<n>.md', 'Final closure requires Shoura’s independent implementation review.', 'Record the final Shoura review.'));
    if (!artifacts.acceptanceCriteriaComplete)
      failures.push(failure('CG-CLOSE-003', 'all acceptance criteria have results', 'qa/acceptance', 'At least one acceptance criterion has no verified result.', 'Record a result and evidence for every criterion.'));
    if ((state?.obligations || []).some((item) => item.status !== 'COMPLETED'))
      failures.push(failure('CG-CLOSE-004', 'all obligations are tracked to completion', 'obligations', 'Outstanding Council obligations remain.', 'Complete or explicitly track each remaining obligation.'));
    if ((state?.tasks || []).some((item) => item.status !== 'COMPLETED'))
      failures.push(failure('CG-CLOSE-007', 'every implementation task has independent QA verification', 'tasks', 'One or more Developer tasks remain unverified.', 'Complete task verification with QA execution evidence.'));
  }

  const status = failures.some((item) => item.status === 'INVALID_STATE') ? 'INVALID_STATE' : failures.length ? 'BLOCKED' : 'PASS';
  return { status, action, ruleCount: failures.length, failures, checkedAt: new Date().toISOString() };
}
