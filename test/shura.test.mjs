import { assert, evaluateCompliance, fs, path, test, root, runtime, temp, run, assertRun, write, proposalBody, seedCongressRound, planBody, createProposal, transition, startCongress, voteFile, writeVotes, passCongress, prepareShoura, authorizeAuthority, runQaTest, qaLine, qaReport, issueToken, sealState } from './runtime-helpers.mjs';

test('consultations remain advisory and cannot alter voting panels', () => {
  const id = createProposal();
  const before = JSON.parse(run('status', id).stdout).state.panels;
  const result = run('consultation', id, '--entity', 'database specialist', '--purpose', 'Assess rollback safety', '--questions', 'Can failed writes restore the prior snapshot?', '--response', 'Use atomic snapshots and verify restoration.', '--evidence', 'Migration transaction guidance.', '--classification', 'TECHNICAL_OPINION');
  assertRun(result, 0, 'consultation was not recorded');
  const record = JSON.parse(result.stdout);
  assert.equal(record.votingRights, false);
  assert.equal(record.executivePermissions, false);
  assert.match(fs.readFileSync(path.join(temp, record.file), 'utf8'), /Voting rights: none/);
  assert.deepEqual(JSON.parse(run('status', id).stdout).state.panels, before);
});

test('Presidential override requires interactive confirmation', () => {
  const id = createProposal();
  const statePath = path.join(temp, '.lx-congress', 'records', 'proposals', id, 'state.json');
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.state = 'CONGRESS_REJECTED';
  const roundId = `${id}-CONGRESS-01`;
  state.counters.congress = 1;
  state.rounds.push({ id: roundId, kind: 'congress', number: 1, proposalVersion: state.version, status: 'REJECTED' });
  state.voteRecords.push({ panel: 'congress', roundId, round: 1, proposalVersion: state.version, governanceVersion: state.governanceVersion, result: 'REJECT', approved: 0 });
  fs.writeFileSync(statePath, JSON.stringify(sealState(id, state), null, 2) + '\n');
  const result = run('override', id, '--stage', 'Congress', '--original', 'REJECT', '--instruction', 'Continue', '--reason', 'Test authorization', '--to', 'SHOURA_REVIEW');
  assertRun(result, 1, 'noninteractive Presidential override passed');
  assert.match(result.stderr, /requires an interactive console/);
  assert.equal(JSON.parse(run('status', id).stdout).state.state, 'CONGRESS_REJECTED');
});

test('Presidential override cannot bypass an open security objection', () => {
  const id = createProposal();
  startCongress(id);
  passCongress(id);
  transition(id, 'SHOURA_REVIEW');
  assertRun(run('round', id, 'shoura'), 0, 'Shoura review round creation failed');
  const objection = run(
    'objection',
    id,
    'open',
    '--by',
    'security-reviewer',
    '--text',
    'Unverified authorization permits execution of a rejected change.',
    '--ref',
    'report/proposal-v1.md#Acceptance criteria',
    '--severity',
    'major',
    '--type',
    'security'
  );
  assertRun(objection, 0, 'security objection was not recorded');
  const result = run('override', id, '--stage', 'Shoura', '--original', 'BLOCKED', '--instruction', 'Continue', '--reason', 'Test blocked override', '--to', 'AUTHORITY');
  assertRun(result, 1, 'Presidential override bypassed an open security objection');
  assert.match(result.stderr, /blocked by open critical security or data-loss blockers/);
  assert.equal(JSON.parse(run('status', id).stdout).state.state, 'POSTPONED_SECURITY');
});

test('security postponement preserves its round and requires a fresh completed Congress reassessment', () => {
  const id = createProposal();
  startCongress(id);
  passCongress(id);
  transition(id, 'SHOURA_REVIEW');
  assertRun(run('round', id, 'shoura'), 0);
  const shouraRound = JSON.parse(run('status', id).stdout).state.rounds.at(-1);
  const objection = run('objection', id, 'open', '--by', 'security-reviewer', '--text', 'Unverified authorization permits an attacker to execute a rejected change.', '--ref', 'report/proposal-v1.md#Acceptance criteria', '--type', 'security', '--remediation', 'Reassess authorization and confirm the rollback evidence.');
  assertRun(objection, 0, 'security objection did not postpone the current round');
  const objectionRecord = JSON.parse(objection.stdout);
  let state = JSON.parse(run('status', id).stdout).state;
  assert.equal(state.state, 'POSTPONED_SECURITY');
  assert.equal(state.rounds.find((item) => item.id === shouraRound.id).status, 'POSTPONED_SECURITY');
  const oldRoundRecord = path.join(temp, '.lx-congress', 'records', 'proposals', id, 'shoura', 'rounds', 'round-01.md');
  assert.match(fs.readFileSync(oldRoundRecord, 'utf8'), /POSTPONED_SECURITY/);
  transition(id, 'CONGRESS_DELIBERATION');
  assertRun(run('round', id, 'congress'), 0);
  seedCongressRound(id);
  const freshRound = JSON.parse(run('status', id).stdout).state.rounds.at(-1);
  assert.notEqual(freshRound.id, state.securityPostponement.originalRoundId);
  const freshRecord = path.join(temp, '.lx-congress', 'records', 'proposals', id, 'congress', 'rounds', 'round-02.md');
  assert.match(fs.readFileSync(freshRecord, 'utf8'), /SECURITY_REASSESSMENT/);
  const agents = JSON.parse(run('status', id).stdout).state.panels.congress;
  const voteDir = writeVotes(id, 'security-reassessment-votes', agents, 'APPROVE', objectionRecord);
  transition(id, 'CONGRESS_VOTING');
  const tally = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'OB-0001');
  assertRun(tally, 0, 'fresh Congress reassessment did not produce a tally');
  assert.equal(JSON.parse(tally.stdout).result, 'PASS');
  assertRun(run('state', id, '--to', 'SHOURA_REVIEW'), 1, 'unresolved security objection progressed to Shoura');
  const verifiedBy = JSON.parse(run('status', id).stdout).state.panels.shoura.find((agent) => agent !== 'security-reviewer');
  const verificationFile = path.join('.lx-congress', 'records', 'proposals', id, 'shoura-verification.md');
  const verification = `VERIFIED_BY: ${verifiedBy}\nOBJECTION_ID: OB-0001\nVERIFICATION: Fresh Congress vote reviewed; authorization remediation and rollback behavior independently verified against current evidence.\nEVIDENCE_REF: report/proposal-v1.md#Acceptance criteria\n`;
  write(verificationFile, verification);
  const resolved = run('objection', id, 'resolve', 'OB-0001', '--resolution', 'The fresh Congress review verified the authorization change and rollback evidence.', '--ref', 'report/proposal-v1.md#Acceptance criteria', '--verification-file', verificationFile, '--verified-by', verifiedBy);
  assertRun(resolved, 0, 'independent security remediation verification failed');
  state = JSON.parse(run('status', id).stdout).state;
  assert.equal(state.voteRecords.filter((item) => item.panel === 'congress').length, 2);
  assert.equal(state.voteRecords[1].roundId, freshRound.id);
  write(verificationFile, `${verification}Tampered after verification.\n`);
  assertRun(run('state', id, '--to', 'SHOURA_REVIEW'), 1, 'tampered Shoura verification reopened blocker incorrectly');
  write(verificationFile, verification);
  assert.equal(transition(id, 'SHOURA_REVIEW'), 'SHOURA_REVIEW');
});

test('workflow distinguishes Shoura revision from rejection and invalidates approvals on version changes', () => {
  const id = createProposal();
  assertRun(run('state', id, '--to', 'SHOURA_REVIEW'), 1, 'illegal transition unexpectedly passed');
  startCongress(id);
  passCongress(id);
  assert.equal(transition(id, 'SHOURA_REVIEW'), 'SHOURA_REVIEW');
  assertRun(run('round', id, 'shoura'), 0, 'Shoura round creation failed');
  const initialPlan = write('initial-plan-body.md', planBody());
  assertRun(run('report', id, '--kind', 'plan', '--actor', 'architecture-reviewer', '--token', issueToken(id, 'architecture-reviewer'), '--body-file', initialPlan), 0, 'initial Shoura plan creation failed');
  assert.equal(transition(id, 'SHOURA_VOTING'), 'SHOURA_VOTING');
  const shoura = JSON.parse(run('status', id).stdout).state.panels.shoura;
  const shouraDir = writeVotes(id, 'shoura-votes', shoura, 'REQUEST_REVISION');
  let result = run('tally', id, '--panel', 'shoura', '--dir', shouraDir, '--objections', 'none');
  assert.equal(JSON.parse(result.stdout).result, 'RETURN_FOR_REVISION');
  assertRun(run('state', id, '--to', 'SHOURA_REJECTED'), 1, 'revision request was recorded as outright rejection');
  for (const state of ['SHOURA_RETURNED', 'REVISION_REQUIRED', 'CONGRESS_DELIBERATION'])
    assert.equal(transition(id, state), state);
  const body = write('proposal-v2-body.md', proposalBody());
  const revision = run('report', id, '--kind', 'proposal', '--actor', 'PRESIDENT', '--body-file', body, '--created-by', 'PRESIDENT', '--reason', 'Incorporate Shoura revision request');
  assertRun(revision, 0, 'revision proposal creation failed');
  assert.equal(JSON.parse(revision.stdout).versionRecord.previousFile, `.lx-congress/records/proposals/${id}/report/proposal-v1.md`);
  assertRun(run('round', id, 'congress'), 0, 'revision Congress round creation failed');
  seedCongressRound(id);
  transition(id, 'CONGRESS_VOTING');
  assertRun(run('state', id, '--to', 'SHOURA_REVIEW'), 1, 'a vote for the old proposal version was reused');
  const status = JSON.parse(run('status', id).stdout);
  assert.equal(status.state.state, 'CONGRESS_VOTING');
  assertRun(run('state', id, '--to', 'SHOURA_APPROVED'), 1, 'illegal transition unexpectedly passed');
  const congressVotes = JSON.parse(run('status', id).stdout).state.panels.congress;
  const congressDir = writeVotes(id, 'revision-congress-votes', congressVotes, 'APPROVE', null, 2);
  const congressTally = run('tally', id, '--panel', 'congress', '--dir', congressDir, '--objections', 'none');
  assert.equal(JSON.parse(congressTally.stdout).result, 'PASS', congressTally.stdout);
  transition(id, 'SHOURA_REVIEW');
  assertRun(run('round', id, 'shoura'), 0, 'Shoura could not review the revised proposal');
  assertRun(run('state', id, '--to', 'SHOURA_VOTING'), 1, 'Shoura reused a plan from the previous proposal version');
  const revisionPlan = write('revision-plan-body.md', planBody());
  assertRun(run('report', id, '--kind', 'plan', '--actor', 'architecture-reviewer', '--token', issueToken(id, 'architecture-reviewer'), '--body-file', revisionPlan), 0, 'revised Shoura plan creation failed');
  transition(id, 'SHOURA_VOTING');
  const shouraVotes = JSON.parse(run('status', id).stdout).state.panels.shoura;
  const revisionShouraDir = writeVotes(id, 'revision-shoura-votes', shouraVotes, 'APPROVE', null, 2);
  const shouraTally = run('tally', id, '--panel', 'shoura', '--dir', revisionShouraDir, '--objections', 'none');
  assert.equal(JSON.parse(shouraTally.stdout).result, 'PASS', shouraTally.stdout);
  assert.ok(fs.existsSync(path.join(temp, '.lx-congress', 'records', 'proposals', id, 'shoura', 'reviews', 'review-02.md')));
  assert.ok(fs.existsSync(path.join(temp, '.lx-congress', 'records', 'proposals', id, 'shoura', 'agents', shouraVotes[0], 'round-02.md')));
  transition(id, 'SHOURA_APPROVED');
  transition(id, 'AUTHORITY');
  assert.equal(JSON.parse(run('status', id).stdout).state.state, 'AUTHORITY');
});

test('Shoura rejection cannot reach the Executive Authority', () => {
  const id = createProposal();
  assertRun(run('run', id, '--command', process.execPath, '--args', '[]'), 1, 'unapproved proposal executed');
  prepareShoura(id);
  const shoura = JSON.parse(run('status', id).stdout).state.panels.shoura;
  const shouraDir = path.join('.lx-congress', 'records', 'proposals', id, 'rejection-votes');
  shoura.forEach((agent, index) => write(path.join(shouraDir, `${agent}.md`), voteFile(index < 3 ? 'APPROVE' : 'REJECT', null, 1, agent, issueToken(id, agent))));
  const partialTally = run('tally', id, '--panel', 'shoura', '--dir', shouraDir, '--objections', 'none');
  assert.equal(JSON.parse(partialTally.stdout).result, 'NO_DECISION', 'three of four Shoura approvals passed');
  shoura.forEach((agent) => write(path.join(shouraDir, `${agent}.md`), voteFile('REJECT', null, 1, agent, issueToken(id, agent))));
  const tally = run('tally', id, '--panel', 'shoura', '--dir', shouraDir, '--objections', 'none');
  assert.equal(JSON.parse(tally.stdout).result, 'REJECT');
  transition(id, 'SHOURA_REJECTED');
  assertRun(run('state', id, '--to', 'AUTHORITY'), 1, 'rejected proposal reached execution');
});

test('Shoura critical blockers require structured records, not self-reported tags', () => {
  const id = createProposal();
  startCongress(id);
  passCongress(id);
  transition(id, 'SHOURA_REVIEW');
  run('round', id, 'shoura');
  const objection = run('objection', id, 'open', '--by', 'security-reviewer', '--text', 'Unverified authorization permits an attacker to execute a rejected change.', '--ref', 'report/proposal-v1.md#Acceptance criteria', '--severity', 'critical', '--type', 'security');
  assertRun(objection, 0, 'critical security objection was not recorded');
  const postponed = JSON.parse(run('status', id).stdout).state;
  assert.equal(postponed.state, 'POSTPONED_SECURITY');
  assert.ok(postponed.rounds.some((round) => round.status === 'REASSESSMENT_PENDING'));

  const secondId = createProposal();
  prepareShoura(secondId);
  const secondAgents = JSON.parse(run('status', secondId).stdout).state.panels.shoura;
  const selfReportedDir = writeVotes(secondId, 'self-reported-votes', secondAgents, 'APPROVE');
  write(path.join(selfReportedDir, 'security-reviewer.md'), voteFile('APPROVE', null, 1, 'security-reviewer', issueToken(secondId, 'security-reviewer')) + 'BLOCKER[security]: unverified claim\n');
  const unverified = run('tally', secondId, '--panel', 'shoura', '--dir', selfReportedDir, '--objections', 'none');
  assert.equal(JSON.parse(unverified.stdout).result, 'PASS');
});

test('critical data-loss objection blocks progression, Presidential override, execution, and final delivery', () => {
  const id = createProposal();
  startCongress(id);
  passCongress(id);
  transition(id, 'SHOURA_REVIEW');
  assertRun(run('round', id, 'shoura'), 0);
  const opened = run('objection', id, 'open', '--by', 'security-reviewer', '--text', 'Concurrent rollback can irreversibly erase committed account records.', '--ref', 'report/proposal-v1.md#Risks', '--severity', 'critical', '--type', 'data-loss', '--remediation', 'Reassess rollback writes and independently verify preserved account records.');
  assertRun(opened, 0, 'critical data-loss objection did not postpone workflow');
  const objection = JSON.parse(opened.stdout);
  const state = JSON.parse(run('status', id).stdout).state;
  assert.equal(state.state, 'POSTPONED_SECURITY');
  assert.equal(state.rounds.find((round) => round.id === objection.postponedRoundId).status, 'POSTPONED_SECURITY');
  assert.ok(state.rounds.some((round) => round.id === objection.reassessmentRoundId && round.kind === 'congress'));
  const blockedOverride = run('override', id, '--stage', 'Congress', '--original', 'REJECT', '--instruction', 'Continue', '--reason', 'Attempt to bypass data-loss blocker', '--to', 'SHOURA_REVIEW');
  assertRun(blockedOverride, 1, 'Presidential override bypassed critical data-loss blocker');
  assert.match(blockedOverride.stderr, /critical security or data-loss blockers/);
  const context = {
    state: { state: 'AUTHORITY', objections: [objection], proposalStatus: 'APPROVED', planStatus: 'APPROVED', approvals: { congress: { status: 'APPROVED' }, shoura: { status: 'APPROVED' } }, obligations: [] },
    artifacts: { proposalExists: true, planExists: true, planApproved: true, congressAuthorized: true, shouraAuthorized: true, historyExists: true, shouraReviewExists: true, acceptanceCriteriaComplete: true },
  };
  assert.ok(evaluateCompliance('CONGRESS_ADVANCE', { ...context, state: { ...context.state, state: 'CONGRESS_VOTING' } }).failures.some((item) => item.ruleId === 'CG-BLOCKER-001'));
  assert.ok(evaluateCompliance('EXECUTION', context).failures.some((item) => item.ruleId === 'CG-BLOCKER-003'));
  assert.ok(evaluateCompliance('FINAL_CLOSURE', context).failures.some((item) => item.ruleId === 'CG-BLOCKER-004'));
});
