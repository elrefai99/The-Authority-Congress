import { assert, evaluateCompliance, fs, path, test, root, runtime, temp, run, assertRun, write, issueTestSession, proposalBody, seedCongressRound, planBody, createProposal, transition, startCongress, voteFile, writeVotes, passCongress, prepareShoura, authorizeAuthority, runQaTest, qaLine, qaReport } from './runtime-helpers.mjs';

test('compliance engine fails closed for missing constitutional evidence', () => {
  const vote = evaluateCompliance('CONGRESS_VOTE', {
    state: { state: 'CONGRESS_VOTING' },
    panel: { congress: ['a', 'b', 'c', 'd', 'e'] },
    round: { id: 'round-1', questions: [], analyses: [] },
  });
  assert.equal(vote.status, 'BLOCKED');
  assert.ok(vote.failures.some((item) => item.ruleId === 'CG-CONGRESS-002'));
  const execution = evaluateCompliance('EXECUTION', { state: { state: 'AUTHORITY' } });
  assert.equal(execution.status, 'INVALID_STATE');
  assert.ok(execution.failures.some((item) => item.ruleId === 'CG-EXEC-002'));
  const members = ['a', 'b', 'c', 'd', 'e'];
  const validRound = (count) => ({
    id: 'round-1',
    questions: members.flatMap((agentId) => Array.from({ length: agentId === 'a' ? count : 3 }, (_, index) => ({
      id: `${agentId}-${index}`,
      roundId: 'round-1',
      agentId,
      specialty: agentId,
      reason: 'Assess account migration failure risk.',
      affects: 'Rollback acceptance check.',
      directedTo: 'USER',
      answerStatus: 'ANSWERED',
      answer: { text: 'Retain and verify account state.', source: 'USER', questionId: `${agentId}-${index}` },
    }))),
    analyses: members.map((agentId) => ({ agentId, roundId: 'round-1', integrityValid: true, digest: agentId })),
  });
  for (const count of [2, 4]) {
    const result = evaluateCompliance('CONGRESS_VOTE', {
      state: { state: 'CONGRESS_VOTING' },
      panel: { congress: members },
      round: validRound(count),
    });
    assert.equal(result.status, 'BLOCKED');
    assert.ok(result.failures.some((item) => item.ruleId === 'CG-CONGRESS-002'));
  }
});

test('new proposal immediately records the exact initial request in Markdown', () => {
  const originalRequest = 'Create a safer account migration with a verified rollback path.';
  const created = run('new', 'Safer account migration', '--tier', 'simple', '--idea', originalRequest);
  assertRun(created, 0, 'proposal initialization failed');
  const { id } = JSON.parse(created.stdout);
  const idea = path.join(temp, '.lx-congress', 'records', 'proposals', id, 'idea.md');
  assert.equal(fs.readFileSync(idea, 'utf8'), `# Original request\n\n${originalRequest}\n`);
});

test('simple, medium, and full tiers use distinct trusted governance rosters', () => {
  const counts = [
    ['simple', 3, 2, 1],
    ['medium', 4, 3, 2],
    ['full', 5, 4, 4],
  ];
  for (const [tier, congress, shoura, developers] of counts) {
    const result = run('new', `${tier} tier`, '--tier', tier);
    assertRun(result, 0);
    const state = JSON.parse(run('status', JSON.parse(result.stdout).id).stdout).state;
    assert.equal(state.panels.congress.length, congress);
    assert.equal(state.panels.shoura.length, shoura);
    assert.equal(state.panels.authority.developers.length, developers);
  }
});

test('a non-interactive session request does not poison legacy state migration', () => {
  const id = createProposal('simple');
  startCongress(id);
  const proposalDir = path.join(temp, '.lx-congress', 'records', 'proposals', id);
  const statePath = path.join(proposalDir, 'state.json');
  const keyPath = path.join(temp, '.lx-congress', 'keys', `${id}.key`);
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.schemaVersion = 2;
  delete state.integrity;
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n');
  fs.rmSync(keyPath, { force: true });
  const failed = run('session', id, 'issue', '--panel', 'congress');
  assertRun(failed, 1);
  assert.match(failed.stderr, /requires an interactive console/);
  assert.equal(fs.existsSync(keyPath), false);
  assert.equal(JSON.parse(run('status', id).stdout).state.schemaVersion, 3);
});

test('Congress question and analysis commands record round-scoped evidence', () => {
  const id = createProposal();
  transition(id, 'CONGRESS_DELIBERATION');
  assertRun(run('round', id, 'congress'), 0, 'Congress discussion round failed');
  assert.ok(fs.existsSync(path.join(temp, '.lx-congress', 'records', 'proposals', id, 'congress', 'rounds', 'round-01.md')));
  const agent = JSON.parse(run('status', id).stdout).state.panels.congress[0];
  const token = issueTestSession(id, agent, { questionsSubmitted: false, analysisUsed: false });
  const questions = write('congress-questions.md', 'QUESTION 1: Which API migration checks prove account data remains consistent during concurrent updates and rollback?\nREASON 1: The migration can race concurrent account writes.\nAFFECTS 1: Account data consistency acceptance check.\nQUESTION 2: How will rollback restore account state if concurrent API migration writes fail?\nREASON 2: Failed writes can corrupt rollback snapshots.\nAFFECTS 2: Recovery behavior acceptance check.\nQUESTION 3: What acceptance measure detects data loss?\nREASON 3: Undetected loss could pass superficial migration checks.\nAFFECTS 3: Data integrity verification.\n');
  const added = run('questions', id, 'add', '--agent', agent, '--token', token, '--body-file', questions);
  assertRun(added, 0, 'constitutional questions were not recorded');
  const records = JSON.parse(added.stdout).questions;
  assert.equal(records.length, 3);
  assert.ok(records.every((item) => item.directedTo === 'USER' && item.answerStatus === 'PENDING'));
  const answer = run('questions', id, 'answer', records[0].id, '--text', 'Use transactional migration snapshots and verify the rollback result.');
  assertRun(answer, 1, 'noninteractive answer was accepted as a Presidential response');
  assert.match(answer.stderr, /requires an interactive console/);
  const analysis = write('independent-analysis.md', 'MAIN_POSITION: The migration should preserve account consistency.\nASSUMPTIONS: Transactional snapshots remain available during concurrent writes.\nEVIDENCE: The proposal defines rollback acceptance criteria and data checks.\nRISKS: Snapshot races can lose recent account updates.\n');
  assertRun(run('analysis', id, '--agent', agent, '--token', token, '--body-file', analysis), 0, 'independent Congress analysis was not recorded');
  const state = JSON.parse(run('status', id).stdout).state;
  assert.equal(state.questions.filter((item) => item.agentId === agent && item.answerStatus === 'PENDING').length, 3);
  assert.ok(state.analyses.some((item) => item.agentId === agent && item.roundId === state.rounds.at(-1).id));
});

test('question gate rejects generic, shallow, overlapping, and unrelated questions', () => {
  write('questions/product-analyst.md', 'QUESTION 1: Any concerns?\nQUESTION 2: Any concerns?\n');
  write('idea.md', 'The API must preserve data during concurrent account migrations and support rollback.');
  let result = run(
    'check',
    '--dir',
    'questions',
    '--expect',
    'product-analyst',
    '--questions',
    '--context-file',
    'idea.md'
  );
  assertRun(result, 1, 'invalid questions unexpectedly passed');
  assert.equal(JSON.parse(result.stdout).results[0].ok, false);

  write(
    'questions/product-analyst.md',
    'QUESTION 1: Which API migration checks prove account data remains consistent, and how will rollback restore state if writes fail?\nQUESTION 2: How will rollback restore account state if concurrent API migration writes fail?\nQUESTION 3: What acceptance measure detects data loss?\n'
  );
  result = run('check', '--dir', 'questions', '--expect', 'product-analyst', '--questions', '--context-file', 'idea.md');
  assertRun(result, 1, 'multi-part question unexpectedly passed');

  write(
    'questions/product-analyst.md',
    'QUESTION 1: Which API migration checks prove account data remains consistent during concurrent updates and rollback?\nQUESTION 2: How can API migration checks prove account data consistency during concurrent updates and rollback?\nQUESTION 3: What evidence proves rollback restores account data after concurrent write failure?\n'
  );
  result = run('check', '--dir', 'questions', '--expect', 'product-analyst', '--questions', '--context-file', 'idea.md');
  assertRun(result, 1, 'repetitive questions unexpectedly passed');
  assert.ok(JSON.parse(result.stdout).results[0].problems.some((problem) => problem.includes('overlap')));

  write(
    'questions/product-analyst.md',
    'QUESTION 1: Which migration policy matters if systems change?\nQUESTION 2: What risk matters if systems change?\nQUESTION 3: What rollback evidence matters if systems change?\n'
  );
  result = run('check', '--dir', 'questions', '--expect', 'product-analyst', '--questions', '--context-file', 'idea.md');
  assertRun(result, 1, 'generic low-context questions unexpectedly passed');

  write(
    'questions/product-analyst.md',
    'QUESTION 1: Which API migration checks prove account data remains consistent during concurrent updates and rollback?\nQUESTION 2: How will rollback restore account state if concurrent API migration writes fail?\n'
  );
  result = run('check', '--dir', 'questions', '--expect', 'product-analyst', '--questions', '--context-file', 'idea.md');
  assertRun(result, 1, 'two questions unexpectedly passed');
  assert.ok(JSON.parse(result.stdout).results[0].problems.some((problem) => problem.includes('exactly QUESTION 1')));

  write(
    'questions/product-analyst.md',
    'QUESTION 1: Which API migration checks prove account data remains consistent during concurrent updates and rollback?\nQUESTION 2: How will rollback restore account state if concurrent API migration writes fail?\nQUESTION 3: What acceptance measure detects data loss?\nQUESTION 4: Which test proves rollback safety?\n'
  );
  result = run(
    'check',
    '--dir',
    'questions',
    '--expect',
    'product-analyst',
    '--questions',
    '--context-file',
    'idea.md'
  );
  assertRun(result, 1, 'extra numbered question unexpectedly passed');

  write(
    'questions/product-analyst.md',
    'QUESTION 1: Which API migration checks prove account data remains consistent during concurrent updates and rollback?\nQUESTION 2: How will rollback restore account state if concurrent API migration writes fail?\nQUESTION 3: What risk does account data metric detect after concurrent migration failure?\n'
  );
  result = run(
    'check',
    '--dir',
    'questions',
    '--expect',
    'product-analyst',
    '--questions',
    '--context-file',
    'idea.md'
  );
  assertRun(result, 0, 'valid questions failed');
});

test('question gate preserves Arabic text and separates distinct task questions', () => {
  write('arabic/idea.md', 'يجب أن يحمي ترحيل الحسابات المتزامن البيانات وأن يدعم التراجع بعد الفشل.');
  write(
    'arabic/product-analyst.md',
    'QUESTION 1: كيف يكشف اختبار ترحيل الحسابات المتزامن فقدان البيانات عند فشل التراجع؟\nQUESTION 2: ما المخاطر التي تمنع استعادة البيانات والحسابات بعد فشل الترحيل المتزامن؟\n'
  );
  fs.appendFileSync(
    path.join(temp, 'arabic/product-analyst.md'),
    '\nQUESTION 3: \u0643\u064a\u0641 \u064a\u062b\u0628\u062a \u0627\u062e\u062a\u0628\u0627\u0631 \u0627\u0644\u062a\u0631\u0627\u062c\u0639 \u0627\u0633\u062a\u0639\u0627\u062f\u0629 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0627\u0644\u062d\u0633\u0627\u0628 \u0628\u0639\u062f \u0641\u0634\u0644 \u0627\u0644\u062a\u0631\u062d\u064a\u0644\u061f\n'
  );
  write(
    'arabic/idea.md',
    '\u064a\u062c\u0628 \u0623\u0646 \u064a\u062d\u0645\u064a \u062a\u0631\u062d\u064a\u0644 \u0627\u0644\u062d\u0633\u0627\u0628\u0627\u062a \u0627\u0644\u0645\u062a\u0632\u0627\u0645\u0646 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0648\u0623\u0646 \u064a\u062f\u0639\u0645 \u0627\u0644\u062a\u0631\u0627\u062c\u0639 \u0628\u0639\u062f \u0627\u0644\u0641\u0634\u0644.'
  );
  write(
    'arabic/product-analyst.md',
    'QUESTION 1: \u0643\u064a\u0641 \u064a\u0643\u0634\u0641 \u0627\u062e\u062a\u0628\u0627\u0631 \u062a\u0631\u062d\u064a\u0644 \u0627\u0644\u062d\u0633\u0627\u0628\u0627\u062a \u0627\u0644\u0645\u062a\u0632\u0627\u0645\u0646 \u0641\u0642\u062f\u0627\u0646 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0639\u0646\u062f \u0641\u0634\u0644 \u0627\u0644\u062a\u0631\u0627\u062c\u0639\u061f\nQUESTION 2: \u0645\u0627 \u0627\u0644\u0645\u062e\u0627\u0637\u0631 \u0627\u0644\u062a\u064a \u062a\u0645\u0646\u0639 \u0627\u0633\u062a\u0639\u0627\u062f\u0629 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0648\u0627\u0644\u062d\u0633\u0627\u0628\u0627\u062a \u0628\u0639\u062f \u0641\u0634\u0644 \u0627\u0644\u062a\u0631\u062d\u064a\u0644 \u0627\u0644\u0645\u062a\u0632\u0627\u0645\u0646\u061f\nQUESTION 3: \u0643\u064a\u0641 \u064a\u062b\u0628\u062a \u0627\u062e\u062a\u0628\u0627\u0631 \u0627\u0644\u062a\u0631\u0627\u062c\u0639 \u0627\u0633\u062a\u0639\u0627\u062f\u0629 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0627\u0644\u062d\u0633\u0627\u0628 \u0628\u0639\u062f \u0641\u0634\u0644 \u0627\u0644\u062a\u0631\u062d\u064a\u0644\u061f\n'
  );
  const result = run('check', '--dir', 'arabic', '--expect', 'product-analyst', '--questions', '--context-file', 'arabic/idea.md');
  assertRun(result, 0, 'valid Arabic questions failed');
  assert.equal(JSON.parse(result.stdout).results[0].ok, true);
});

test('Arabic proposal evidence is retrieved and tallied', () => {
  const id = createProposal();
  const heading = 'Acceptance criteria';
  const claim = '\u064a\u062d\u0645\u064a \u0627\u0644\u0645\u0644\u062e\u0635 \u0628\u064a\u0627\u0646\u0627\u062a \u0627\u0644\u062d\u0633\u0627\u0628 \u0648\u064a\u062f\u0639\u0645 \u0627\u0644\u062a\u0631\u0627\u062c\u0639.';
  const proposal = write('arabic-proposal.md', proposalBody(claim));
  assertRun(run('report', id, '--kind', 'proposal', '--actor', 'PRESIDENT', '--body-file', proposal, '--created-by', 'PRESIDENT', '--reason', 'Add Arabic acceptance evidence'), 0);
  startCongress(id);
  const agents = JSON.parse(run('status', id).stdout).state.panels.congress;
  const directory = path.join('.lx-congress', 'records', 'proposals', id, 'arabic-votes');
  for (const agent of agents) {
    const vote = voteFile('APPROVE', null, 2).replace(/\r?\n/g, '\n');
    const lines = vote.split('\n').map((line) => line.startsWith('EVIDENCE: ')
      ? 'EVIDENCE: ' + claim
      : line.startsWith('EVIDENCE_REF: ')
        ? 'EVIDENCE_REF: report/proposal-v2.md#' + heading
        : line.startsWith('EVIDENCE_QUOTE: ')
          ? 'EVIDENCE_QUOTE: "' + claim + '"'
          : line.startsWith('OBJECTION_RESOLUTION: ')
            ? ''
            : line);
    write(path.join(directory, agent + '.md'), lines.join('\n'));
  }
  transition(id, 'CONGRESS_VOTING');
  const tally = run('tally', id, '--panel', 'congress', '--dir', directory, '--objections', 'none');
  assertRun(tally, 0);
  assert.equal(JSON.parse(tally.stdout).result, 'PASS', tally.stdout);
});

test('tally rejects forged role tokens even when a vote file uses a trusted agent name', () => {
  const id = createProposal('simple');
  startCongress(id);
  const agents = JSON.parse(run('status', id).stdout).state.panels.congress;
  const voteDir = path.join('.lx-congress', 'records', 'proposals', id, 'forged-votes');
  writeVotes(id, voteDir, agents, 'APPROVE');
  const forged = path.join(voteDir, `${agents[0]}.md`);
  write(forged, fs.readFileSync(path.join(temp, '.lx-congress', 'records', 'proposals', id, forged), 'utf8').replace(/^AGENT_TOKEN:.*$/m, 'AGENT_TOKEN: product-analyst.fake-round.invalid.invalid'));
  transition(id, 'CONGRESS_VOTING');
  const result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'none');
  assertRun(result, 0);
  const tally = JSON.parse(result.stdout);
  assert.equal(tally.result, 'INCOMPLETE');
  assert.ok(tally.invalid.some((item) => item.problems.some((problem) => problem.includes('signed role session'))));
});

test('vote tally binds trusted members, thresholds, evidence, objections, versions, and discussion rounds', () => {
  const id = createProposal();
  startCongress(id);
  const objectionResult = run(
    'objection',
    id,
    'open',
    '--by',
    'software-architect',
    '--text',
    'Concurrent updates may overwrite the rollback snapshot and lose account changes.',
    '--ref',
    'report/proposal-v1.md#Acceptance criteria',
    '--severity',
    'major'
  );
  assertRun(objectionResult, 0, 'structured objection creation failed');
  const objection = JSON.parse(objectionResult.stdout);
  const verifiedBy = JSON.parse(run('status', id).stdout).state.panels.shoura.find((agent) => agent !== 'security-reviewer');
  const verifiedResolution = run('objection', id, 'resolve', objection.id, '--resolution', 'The proposal now requires an explicit rollback check for concurrent account updates.', '--ref', 'report/proposal-v1.md#Acceptance criteria', '--verified-by', verifiedBy);
  assertRun(verifiedResolution, 0, 'structured objection resolution failed');
  objection.status = 'RESOLVED';
  transition(id, 'CONGRESS_VOTING');
  const voteDir = path.join('.lx-congress', 'records', 'proposals', id, 'votes');
  const agents = JSON.parse(run('status', id).stdout).state.panels.congress;
  writeVotes(id, 'votes', agents, 'APPROVE', objection);
  write(path.join(voteDir, 'devils-advocate.md'), 'DECISION: APPROVE\nJUSTIFICATION: Looks good.\nEVIDENCE: The plan says so.\nOBJECTIONS_ADDRESSED: OB-0001\n');
  let result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'OB-0001');
  assertRun(result, 0, 'vote tally execution failed');
  assert.equal(JSON.parse(result.stdout).result, 'INCOMPLETE');

  write(path.join(voteDir, 'devils-advocate.md'), 'DECISION: APPROVE\nMAIN_POSITION: This vote supports the plan based on migration and rollback evidence.\nASSUMPTIONS: Existing tests represent all relevant account write behaviors.\nSTRONGEST_COUNTERARGUMENT: The tests may not expose a concurrent rollback race.\nDECISION_CHANGING_EVIDENCE: A reproduced data loss case would change the decision.\nSUPPORTING_EVIDENCE: The proposal includes a rollback acceptance test.\nRISKS_AND_LIMITATIONS: The runtime cannot prove the quality of unexecuted tests.\nJUSTIFICATION: The vote is supported by detailed migration considerations and thorough review of the proposal.\nEVIDENCE: The plan contains relevant statements about migration safety and system quality.\nEVIDENCE_REF: missing-plan.md#acceptance\nOBJECTIONS_ADDRESSED: OB-0001\nOBJECTION_RESOLUTION: OB-0001 - RESOLVED: The proposal adds a rollback acceptance check that addresses the concern. | EVIDENCE_REF: report/proposal-v1.md#Acceptance criteria\n');
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'OB-0001');
  assert.equal(JSON.parse(result.stdout).result, 'INCOMPLETE');
  assert.ok(JSON.parse(result.stdout).invalid[0].problems.some((problem) => problem.includes('MISSING_SOURCE')));

  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'OB-0001', '--threshold', '1');
  assertRun(result, 1, 'caller-controlled threshold unexpectedly accepted');
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'OB-0001', '--expect', 'devils-advocate');
  assertRun(result, 1, 'caller-controlled panel unexpectedly accepted');

  for (const agent of agents) write(path.join(voteDir, `${agent}.md`), voteFile('APPROVE', objection));
  const firstVote = path.join(voteDir, `${agents[0]}.md`);
  write(firstVote, voteFile('APPROVE', objection).replace('The proposal preserves account data and verifies rollback behavior.', 'This quote does not exist in the cited source.'));
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'OB-0001');
  assert.equal(JSON.parse(result.stdout).result, 'INCOMPLETE');
  assert.ok(JSON.parse(result.stdout).invalid[0].problems.some((problem) => problem.includes('QUOTE_NOT_FOUND')));
  write(firstVote, voteFile('APPROVE', objection).replace('report/proposal-v1.md#Acceptance criteria', 'report/proposal-v1.md#MissingSection'));
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'OB-0001');
  assert.equal(JSON.parse(result.stdout).evidenceChecks[agents[0]].status, 'MISSING_LOCATION');
  write('evidence-conflict.md', '## Evidence\nThe proposal does not preserve account data and verifies rollback behavior.\n');
  write(firstVote, voteFile('APPROVE', objection)
    .replace('report/proposal-v1.md#Acceptance criteria', 'evidence-conflict.md#Evidence')
    .replace('The proposal preserves account data and verifies rollback behavior.', 'The proposal does not preserve account data and verifies rollback behavior.'));
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'OB-0001');
  assert.equal(JSON.parse(result.stdout).result, 'INCOMPLETE');
  assert.ok(JSON.parse(result.stdout).invalid[0].problems.some((problem) => problem.includes('CONTRADICTED')));
  for (const agent of agents) write(path.join(voteDir, `${agent}.md`), voteFile('APPROVE', objection));
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'OB-0001');
  assert.equal(JSON.parse(result.stdout).result, 'PASS', result.stdout);
  const tally = JSON.parse(result.stdout);
  assert.equal(tally.evidenceChecks[agents[0]].status, 'RELEVANT_QUOTE');
  assert.equal(tally.evidenceChecks[agents[0]].semanticCorrectness, 'DIRECT_QUOTE');
  assert.match(tally.evidenceChecks[agents[0]].retrievedExcerpt, /preserves account data/);
  assert.equal(tally.reports.length, 5);
  assert.ok(tally.reports.every((file) => fs.existsSync(path.join(temp, file))));
  assertRun(run('new', 'Injected panel', '--tier', 'complex', '--congress', 'developer'), 1, 'caller changed council membership');
  assert.equal(run('tally', id, '--panel', 'congress', '--dir', voteDir).status, 1);
});

test('Congress rejection and tied votes cannot advance to Shoura', () => {
  const rejectedId = createProposal();
  startCongress(rejectedId);
  const congress = JSON.parse(run('status', rejectedId).stdout).state.panels.congress;
  const rejectedDir = writeVotes(rejectedId, 'rejected-votes', congress, 'REJECT');
  transition(rejectedId, 'CONGRESS_VOTING');
  const rejected = run('tally', rejectedId, '--panel', 'congress', '--dir', rejectedDir, '--objections', 'none');
  assert.equal(JSON.parse(rejected.stdout).result, 'REJECT', rejected.stdout);
  transition(rejectedId, 'CONGRESS_REJECTED');
  assertRun(run('state', rejectedId, '--to', 'SHOURA_REVIEW'), 1, 'Congress rejection reached Shoura');

  const tiedId = createProposal('medium');
  startCongress(tiedId);
  const members = JSON.parse(run('status', tiedId).stdout).state.panels.congress;
  const tiedDir = path.join('.lx-congress', 'records', 'proposals', tiedId, 'tied-votes');
  members.forEach((member, index) => write(path.join(tiedDir, `${member}.md`), voteFile(index < 2 ? 'APPROVE' : index < 4 ? 'REJECT' : 'ABSTAIN')));
  transition(tiedId, 'CONGRESS_VOTING');
  const tied = run('tally', tiedId, '--panel', 'congress', '--dir', tiedDir, '--objections', 'none');
  assert.equal(JSON.parse(tied.stdout).result, 'NO_DECISION');
  transition(tiedId, 'CONGRESS_DELIBERATION');
  assertRun(run('round', tiedId, 'congress'), 0, 'Congress could not reopen a tie');
});
