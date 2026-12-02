import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { evaluateCompliance } from '../core/runtime/compliance.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtime = path.join(root, 'core', 'runtime', 'lx.mjs');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'tac-runtime-'));
const run = (...args) =>
  spawnSync(process.execPath, [runtime, ...args], {
    cwd: temp,
    encoding: 'utf8',
    env: { ...process.env, LX_ROOT: temp },
  });
const assertRun = (result, expected, message = '') =>
  assert.equal(result.status, expected, `${message}\n${result.stderr || result.error || result.stdout || ''}`);
const write = (file, content) => {
  const target = path.join(temp, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
  return target;
};
const proposalBody = (acceptance = 'The proposal preserves account data and verifies rollback behavior.') => `# Proposal\n\n## Problem statement\nConcurrent account migrations risk data loss.\n\n## Objective\nPreserve account data through migration failures.\n\n## Scope\nCover migration, rollback, and verification.\n\n## Proposed solution\nAdd transactional migration and rollback checks.\n\n## Functional requirements\nPreserve account data and restore state after failed writes.\n\n## Non-functional requirements\nKeep migration latency within current service limits.\n\n## Security requirements\nReject unauthorized migration execution.\n\n## Constraints\nUse existing runtime and dependencies.\n\n## Dependencies\nExisting account storage and test runner.\n\n## Risks\nConcurrent rollback can lose writes.\n\n## Assumptions\nCurrent test data represents production account state.\n\n## Acceptance criteria\n- ${acceptance}\n\n## Expected results\nFailed migrations restore account data.\n\n## Congress decisions\nCongress approval required.\n\n## Voting record\nSee current Congress round.\n\n## Related round references\nLink current proposal round.\n\n## Outstanding obligations\nNone before execution.\n`;
const seedCongressRound = (id) => {
  const statePath = path.join(temp, '.lx-congress', 'records', 'proposals', id, 'state.json');
  const st = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  const round = st.rounds.at(-1);
  for (const agentId of st.panels.congress) {
    for (let index = 1; index <= 3; index++) {
      const text = `How does ${agentId} verify account migration rollback risk ${index}?`;
      st.questions.push({
        id: `Q-${agentId}-${index}-${round.number}`,
        roundId: round.id,
        agentId,
        specialty: agentId,
        text,
        reason: `The ${agentId} specialty must assess a distinct migration risk ${index}.`,
        affects: `Account migration acceptance criterion ${index}.`,
        directedTo: 'USER',
        answerStatus: 'ANSWERED',
        answer: { questionId: `Q-${agentId}-${index}-${round.number}`, text: `User answer ${index}.`, source: 'USER' },
      });
    }
    const file = path.join('.lx-congress', 'records', 'proposals', id, 'congress', `round-${String(round.number).padStart(2, '0')}`, 'analysis', `${agentId}.md`);
    write(file, `MAIN_POSITION: ${agentId} assesses the proposal independently.\nASSUMPTIONS: Existing account migration behavior is represented by tests.\nEVIDENCE: Proposal acceptance criteria describe rollback verification.\nRISKS: Concurrent writes may expose data loss.\n`);
    const absoluteFile = path.join(temp, file);
    st.analyses.push({ id: `A-${agentId}-${round.number}`, roundId: round.id, agentId, proposalVersion: st.version, file: file.replaceAll('\\', '/'), digest: createHash('sha256').update(fs.readFileSync(absoluteFile)).digest('hex') });
  }
  fs.writeFileSync(statePath, JSON.stringify(st, null, 2) + '\n');
};
const planBody = () => `# Execution plan\n\n## Objective\nPreserve account data through migration failures.\n\n## Scope\nMigration and rollback code only.\n\n## Functional requirements\nPreserve account data and restore failed writes.\n\n## Non-functional requirements\nMaintain service latency.\n\n## Security requirements\nEnforce migration authorization.\n\n## Task breakdown\nOne task for migration and one for rollback verification.\n\n## Dependencies\nExisting storage API.\n\n## Expected files\nMigration module and tests.\n\n## Implementation sequence\nImplement rollback, then verify.\n\n## Risks\nConcurrent writes may race.\n\n## Tests\nRun migration and rollback tests.\n\n## Acceptance criteria\n- The proposal preserves account data and verifies rollback behavior.\n\n## Verification procedures\nRun the linked test suite.\n\n## Rollback procedures\nRestore previous migration version.\n\n## Stop conditions\nStop on data loss or failed rollback.\n\n## Constraints\nUse current dependencies.\n\n## Outstanding obligations\nShoura reviews final implementation.\n`;
test('compliance engine fails closed for missing constitutional evidence', () => {
  const vote = evaluateCompliance('CONGRESS_VOTE', {
    state: { state: 'CONGRESS_VOTING' },
    panel: { congress: ['a', 'b', 'c', 'd', 'e'] },
    round: { id: 'round-1', questions: [], analyses: [] },
  });
  assert.equal(vote.status, 'BLOCKED');
  assert.ok(vote.failures.some((item) => item.ruleId === 'CG-CONGRESS-002'));
  const execution = evaluateCompliance('EXECUTION', { state: { state: 'AUTHORITY' } });
  assert.equal(execution.status, 'BLOCKED');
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

test('Congress question and analysis commands record round-scoped evidence', () => {
  const id = createProposal();
  transition(id, 'CONGRESS_DELIBERATION');
  assertRun(run('round', id, 'congress'), 0, 'Congress discussion round failed');
  const agent = JSON.parse(run('status', id).stdout).state.panels.congress[0];
  const questions = write('congress-questions.md', 'QUESTION 1: Which API migration checks prove account data remains consistent during concurrent updates and rollback?\nREASON 1: The migration can race concurrent account writes.\nAFFECTS 1: Account data consistency acceptance check.\nQUESTION 2: How will rollback restore account state if concurrent API migration writes fail?\nREASON 2: Failed writes can corrupt rollback snapshots.\nAFFECTS 2: Recovery behavior acceptance check.\nQUESTION 3: What acceptance measure detects data loss?\nREASON 3: Undetected loss could pass superficial migration checks.\nAFFECTS 3: Data integrity verification.\n');
  const added = run('questions', id, 'add', '--agent', agent, '--body-file', questions);
  assertRun(added, 0, 'constitutional questions were not recorded');
  const records = JSON.parse(added.stdout).questions;
  assert.equal(records.length, 3);
  assert.ok(records.every((item) => item.directedTo === 'USER' && item.answerStatus === 'PENDING'));
  const answer = run('questions', id, 'answer', records[0].id, '--text', 'Use transactional migration snapshots and verify the rollback result.');
  assertRun(answer, 1, 'noninteractive answer was accepted as a Presidential response');
  assert.match(answer.stderr, /requires an interactive console/);
  const analysis = write('independent-analysis.md', 'MAIN_POSITION: The migration should preserve account consistency.\nASSUMPTIONS: Transactional snapshots remain available during concurrent writes.\nEVIDENCE: The proposal defines rollback acceptance criteria and data checks.\nRISKS: Snapshot races can lose recent account updates.\n');
  assertRun(run('analysis', id, '--agent', agent, '--body-file', analysis), 0, 'independent Congress analysis was not recorded');
  const state = JSON.parse(run('status', id).stdout).state;
  assert.equal(state.questions.filter((item) => item.agentId === agent && item.answerStatus === 'PENDING').length, 3);
  assert.ok(state.analyses.some((item) => item.agentId === agent && item.roundId === state.rounds.at(-1).id));
});

const createProposal = (tier = 'complex') => {
  const created = run('new', 'Test proposal', '--tier', tier);
  assertRun(created, 0, 'proposal creation failed');
  const id = JSON.parse(created.stdout).id;
  const body = write('proposal-body.md', proposalBody());
  const proposal = run('report', id, '--kind', 'proposal', '--body-file', body);
  assertRun(proposal, 0, 'proposal version creation failed');
  return id;
};
const transition = (id, state) => {
  const result = run('state', id, '--to', state);
  assertRun(result, 0, 'state transition failed');
  return JSON.parse(result.stdout).state;
};
const startCongress = (id) => {
  transition(id, 'CONGRESS_DELIBERATION');
  assertRun(run('round', id, 'congress'), 0, 'Congress round creation failed');
  seedCongressRound(id);
};
const voteFile = (decision, objection = null, version = 1) =>
  `DECISION: ${decision}\nMAIN_POSITION: The current proposal meets the defined acceptance needs with bounded implementation scope.\nASSUMPTIONS: Existing account data behavior matches the repository evidence reviewed for this vote.\nSTRONGEST_COUNTERARGUMENT: Concurrent writes could still expose a migration failure not covered by current evidence.\nDECISION_CHANGING_EVIDENCE: A reproducible data-loss case would change this vote to reject pending a fix.\nSUPPORTING_EVIDENCE: The proposal defines acceptance checks and rollback behavior for account data.\nRISKS_AND_LIMITATIONS: Runtime checks cannot prove host isolation or semantic correctness of every test.\nJUSTIFICATION: Approve because the proposal addresses the stated risks and required behavior.\nEVIDENCE: The proposal defines acceptance checks and rollback behavior for account data.\nEVIDENCE_CLASSIFICATION: TECHNICAL_OPINION\nEVIDENCE_REF: report/proposal-v${version}.md#Acceptance criteria\nEVIDENCE_QUOTE: \"The proposal preserves account data and verifies rollback behavior.\"\nOBJECTIONS_ADDRESSED: ${objection ? objection.id : 'none'}\n${objection ? `OBJECTION_RESOLUTION: ${objection.id} - ${objection.status === 'OPEN' ? 'UNRESOLVED' : 'RESOLVED'}: The proposal preserves account data and verifies rollback behavior. | EVIDENCE_REF: report/proposal-v${version}.md#Acceptance criteria | EVIDENCE_QUOTE: \"The proposal preserves account data and verifies rollback behavior.\"\n` : ''}`;
const writeVotes = (id, directory, agents, decision, objection = null, version = 1) => {
  const folder = path.join('.lx-congress', 'records', 'proposals', id, directory);
  for (const agent of agents) write(path.join(folder, `${agent}.md`), voteFile(decision, objection, version));
  return folder;
};
const passCongress = (id, directory = 'congress-votes') => {
  const agents = JSON.parse(run('status', id).stdout).state.panels.congress;
  directory = writeVotes(id, directory, agents, 'APPROVE');
  transition(id, 'CONGRESS_VOTING');
  const result = run('tally', id, '--panel', 'congress', '--dir', directory, '--objections', 'none');
  assertRun(result, 0, 'Congress tally failed to run');
  assert.equal(JSON.parse(result.stdout).result, 'PASS', result.stdout);
};
const prepareShoura = (id) => {
  startCongress(id);
  passCongress(id);
  transition(id, 'SHOURA_REVIEW');
  assertRun(run('round', id, 'shoura'), 0, 'Shoura round creation failed');
  const body = write('plan-body.md', planBody());
  assertRun(run('report', id, '--kind', 'plan', '--body-file', body), 0, 'Shoura plan creation failed');
  transition(id, 'SHOURA_VOTING');
};
const authorizeAuthority = (id, directory = 'shoura-votes') => {
  prepareShoura(id);
  const agents = JSON.parse(run('status', id).stdout).state.panels.shoura;
  directory = writeVotes(id, directory, agents, 'APPROVE');
  const tally = run('tally', id, '--panel', 'shoura', '--dir', directory, '--objections', 'none');
  assert.equal(JSON.parse(tally.stdout).result, 'PASS', tally.stdout);
  transition(id, 'SHOURA_APPROVED');
  transition(id, 'AUTHORITY');
};
const runQaTest = (id, file = 'qa.test.mjs') => {
  const testFile = write(file, "import test from 'node:test'; import assert from 'node:assert/strict'; test('runtime test', () => assert.equal(1 + 1, 2));\n");
  return run('run', id, '--command', process.execPath, '--args', JSON.stringify(['--test', testFile]));
};
const qaLine = (id, record) => {
  const execution = JSON.parse(fs.readFileSync(path.join(temp, record.file), 'utf8'));
  const command = [execution.command, ...execution.args].join(' ');
  return `CMD: ${command} | EXECUTION: ${record.id} | LOG: ${record.file}`;
};
const qaReport = (criteria, commands, decision = 'PASS') => {
  const evidenceId = criteria.match(/EXECUTION:([0-9a-f-]{36})/i)?.[1] || '00000000-0000-0000-0000-000000000000';
  return `DECISION: ${decision}\nMAIN_POSITION: Validation result follows the captured runtime test outcomes.\nASSUMPTIONS: The recorded command is the required test for the approved acceptance criteria.\nSTRONGEST_COUNTERARGUMENT: Passing tests may miss behavior outside the exercised cases.\nDECISION_CHANGING_EVIDENCE: Any nonzero required command changes the result to FAIL.\nSUPPORTING_EVIDENCE: Runtime execution records contain captured stdout, stderr, and exit codes.\nRISKS_AND_LIMITATIONS: Local records do not prove isolation from the host operating system account.\nFINDINGS: recorded test evidence\nRISKS: no unverified claims\nRECOMMENDATIONS: none\nREQUIRED_ACTIONS: none\n${criteria}\n| The proposal preserves account data and verifies rollback behavior. | PASS | EXECUTION:${evidenceId} |\n${commands.join('\n')}\n`;
};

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
  assertRun(run('report', id, '--kind', 'proposal', '--body-file', proposal, '--created-by', 'PRESIDENT', '--reason', 'Add Arabic acceptance evidence'), 0);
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
  assert.equal(tally.evidenceChecks[agents[0]].semanticCorrectness, 'UNVERIFIED');
  assert.match(tally.evidenceChecks[agents[0]].retrievedExcerpt, /preserves account data/);
  assert.equal(tally.reports.length, 5);
  assert.ok(tally.reports.every((file) => fs.existsSync(path.join(temp, file))));
  assertRun(run('new', 'Injected panel', '--tier', 'complex', '--congress', 'developer'), 1, 'caller changed council membership');
  assert.equal(run('tally', id, '--panel', 'congress', '--dir', voteDir).status, 1);
});

test('runtime execution records real QA output and rejects failed checks', () => {
  const id = createProposal('simple');
  authorizeAuthority(id);
  assertRun(run('task', id, 'add', '--task-id', 'T-SETUP', '--owner', 'developer', '--text', 'Prepare the approved implementation and verify its acceptance criteria.', '--files', 'src/setup.mjs'), 0);
  assertRun(run('task', id, 'start', 'T-SETUP'), 0);
  const taskResult = run('run', id, '--command', process.execPath, '--args', JSON.stringify(['-e', 'process.stdout.write("task ready")']), '--task', 'T-SETUP');
  assertRun(taskResult, 0, 'Authority setup command failed');
  const taskExecution = JSON.parse(taskResult.stdout);
  const taskRecord = JSON.parse(fs.readFileSync(path.join(temp, taskExecution.file), 'utf8'));
  assert.equal(taskRecord.taskId, 'T-SETUP');
  assert.equal(taskRecord.planTaskId, 'T-SETUP');
  assert.ok(taskRecord.responsibleAgent);
  assert.ok(taskRecord.reason);
  assert.ok(taskRecord.testsExecuted);
  const history = fs.readFileSync(path.join(temp, '.lx-congress', 'records', 'proposals', id, 'history.md'), 'utf8');
  assert.match(history, /Execution step/);
  assert.match(history, /Changed files/);
  assert.match(history, /Outstanding work/);
  assertRun(run('task', id, 'complete', 'T-SETUP', '--execution', taskExecution.id), 0);
  transition(id, 'QA_VALIDATION');
  const passing = runQaTest(id);
  assertRun(passing, 0, 'actual Node test command failed');
  const passingRecord = JSON.parse(passing.stdout);
  const npmTestFile = write('npm.test.mjs', "import test from 'node:test'; import assert from 'node:assert/strict'; test('npm script', () => assert.equal(2 + 2, 4));\n");
  write('package.json', JSON.stringify({ scripts: { test: 'node --test npm.test.mjs' } }));
  const npmResult = run('run', id, '--command', 'npm', '--args', JSON.stringify(['test']));
  assertRun(npmResult, 0, 'actual npm test command failed');
  const npmRecord = JSON.parse(npmResult.stdout);
  const failingFile = write('qa-fail.test.mjs', "import test from 'node:test'; test('failure', () => { throw new Error('expected failure'); });\n");
  const failing = run('run', id, '--command', process.execPath, '--args', JSON.stringify(['--test', failingFile]));
  assertRun(failing, 1, 'failing test command returned success');
  const failingRecord = JSON.parse(failing.stdout);
  write(
    'qa-fail.md',
    qaReport('| Unit tests | PASS | EXECUTION:' + passingRecord.id + ' |\n| npm tests | PASS | EXECUTION:' + npmRecord.id + ' |', [qaLine(id, passingRecord), qaLine(id, npmRecord), qaLine(id, failingRecord)])
  );
  const result = run('check', 'qa-fail.md', '--qa', '--id', id);
  assertRun(result, 1, 'QA with a failed command unexpectedly passed');
  assert.equal(JSON.parse(run('status', id).stdout).state.qaRecords[0].result, 'FAIL');
  transition(id, 'QA_FAILED');
  transition(id, 'AUTHORITY');
  transition(id, 'QA_VALIDATION');
  const recovered = runQaTest(id, 'qa-recovered.test.mjs');
  assertRun(recovered, 0, 'recovery QA command failed');
  const recoveredRecord = JSON.parse(recovered.stdout);
  write('qa-recovered.md', qaReport('| Unit tests | PASS | EXECUTION:' + recoveredRecord.id + ' |', [qaLine(id, recoveredRecord)]));
  assertRun(run('check', 'qa-recovered.md', '--qa', '--id', id), 0, 'recovered QA evidence failed');
  transition(id, 'AUTHORITY_REVIEW');
  assert.equal(JSON.parse(run('status', id).stdout).state.state, 'AUTHORITY_REVIEW');
});

test('QA rejects fabricated exit codes and reports without runtime provenance', () => {
  const id = createProposal();
  write(
    'qa-fake.md',
    'DECISION: PASS\nFINDINGS: claimed test evidence\nRISKS: none\nRECOMMENDATIONS: none\nREQUIRED_ACTIONS: none\n| Unit tests | PASS | EXECUTION:00000000-0000-0000-0000-000000000000 |\nCMD: npm test | EXIT: 0 | LOG: invented.log\n'
  );
  const result = run('check', 'qa-fake.md', '--qa', '--id', id);
  assertRun(result, 1, 'fabricated QA evidence unexpectedly passed');
  const problems = JSON.parse(result.stdout).results[0].problems;
  assert.ok(problems.some((problem) => problem.includes('malformed CMD evidence line')));
  assert.ok(problems.some((problem) => problem.includes('no CMD evidence lines')));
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
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n');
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
  assert.match(result.stderr, /blocked by open security objections/);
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
  const resolved = run('objection', id, 'resolve', 'OB-0001', '--resolution', 'The fresh Congress review verified the authorization change and rollback evidence.', '--ref', 'report/proposal-v1.md#Acceptance criteria', '--verified-by', verifiedBy);
  assertRun(resolved, 0, 'independent security remediation verification failed');
  state = JSON.parse(run('status', id).stdout).state;
  assert.equal(state.voteRecords.filter((item) => item.panel === 'congress').length, 2);
  assert.equal(state.voteRecords[1].roundId, freshRound.id);
  assert.equal(transition(id, 'SHOURA_REVIEW'), 'SHOURA_REVIEW');
});

test('legacy state migrates without deleting history and invalidates prior approvals', () => {
  const id = createProposal();
  const statePath = path.join(temp, '.lx-congress', 'records', 'proposals', id, 'state.json');
  const legacy = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  delete legacy.schemaVersion;
  legacy.panels = { congress: ['devils-advocate'], shoura: ['security-reviewer'], developers: 1 };
  legacy.voteRecords = [{ panel: 'congress', result: 'PASS', proposalVersion: 1, round: 1 }];
  fs.writeFileSync(statePath, JSON.stringify(legacy, null, 2) + '\n');
  const migrated = JSON.parse(run('status', id).stdout).state;
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.governanceVersion, 0);
  assert.equal(migrated.migration.approvalsInvalidated, true);
  assert.deepEqual(migrated.panels.congress, ['product-analyst', 'software-architect', 'senior-engineer', 'security-reliability', 'devils-advocate']);
  assert.equal(migrated.voteRecords[0].result, 'PASS');
  transition(id, 'CONGRESS_DELIBERATION');
  const persisted = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  assert.equal(persisted.schemaVersion, 2);
  assert.equal(persisted.voteRecords[0].governanceVersion, undefined);
});

test('write guard blocks traversal and symlink escapes', () => {
  const guard = path.join(root, 'core', 'runtime', 'guard.mjs');
  const invoke = (target) => spawnSync(process.execPath, [guard, 'developer'], {
    cwd: temp,
    encoding: 'utf8',
    input: JSON.stringify({ cwd: temp, tool_name: 'Write', tool_input: { file_path: target } }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: temp },
  });
  assert.equal(invoke('../outside.txt').status, 2);
  const outside = path.resolve(temp, '..', `${path.basename(temp)}-outside`);
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, 'evidence.md'), 'secret evidence\n');
  const proposalRoot = path.join(temp, '.lx-congress', 'records', 'proposals');
  fs.mkdirSync(proposalRoot, { recursive: true });
  const link = path.join(proposalRoot, 'escape');
  fs.symlinkSync(outside, link, 'junction');
  assert.equal(invoke(path.join('.lx-congress', 'records', 'proposals', 'escape', 'written.md')).status, 2);
  const id = createProposal();
  startCongress(id);
  const proposalDir = path.join(temp, '.lx-congress', 'records', 'proposals', id);
  fs.symlinkSync(outside, path.join(proposalDir, 'escape'), 'junction');
  const agents = JSON.parse(run('status', id).stdout).state.panels.congress;
  const voteDir = path.join('.lx-congress', 'records', 'proposals', id, 'escape-votes');
  for (const agent of agents) {
    const vote = voteFile('APPROVE')
      .replace('report/proposal-v1.md#Acceptance criteria', 'escape/evidence.md#Evidence')
      .replace('The proposal preserves account data and verifies rollback behavior.', 'secret evidence');
    write(path.join(voteDir, `${agent}.md`), vote);
  }
  transition(id, 'CONGRESS_VOTING');
  const escapedEvidence = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'none');
  assert.equal(JSON.parse(escapedEvidence.stdout).result, 'INCOMPLETE');
  assert.equal(JSON.parse(escapedEvidence.stdout).evidenceChecks[agents[0]].status, 'INACCESSIBLE_SOURCE');
});

test('workflow distinguishes Shoura revision from rejection and invalidates approvals on version changes', () => {
  const id = createProposal();
  assertRun(run('state', id, '--to', 'SHOURA_REVIEW'), 1, 'illegal transition unexpectedly passed');
  startCongress(id);
  passCongress(id);
  assert.equal(transition(id, 'SHOURA_REVIEW'), 'SHOURA_REVIEW');
  assertRun(run('round', id, 'shoura'), 0, 'Shoura round creation failed');
  const initialPlan = write('initial-plan-body.md', planBody());
  assertRun(run('report', id, '--kind', 'plan', '--body-file', initialPlan), 0, 'initial Shoura plan creation failed');
  assert.equal(transition(id, 'SHOURA_VOTING'), 'SHOURA_VOTING');
  const shoura = JSON.parse(run('status', id).stdout).state.panels.shoura;
  const shouraDir = path.join('.lx-congress', 'records', 'proposals', id, 'shoura-votes');
  shoura.forEach((agent) => write(path.join(shouraDir, `${agent}.md`), voteFile('REQUEST_REVISION')));
  let result = run('tally', id, '--panel', 'shoura', '--dir', shouraDir, '--objections', 'none');
  assert.equal(JSON.parse(result.stdout).result, 'RETURN_FOR_REVISION');
  assertRun(run('state', id, '--to', 'SHOURA_REJECTED'), 1, 'revision request was recorded as outright rejection');
  for (const state of ['SHOURA_RETURNED', 'REVISION_REQUIRED', 'CONGRESS_DELIBERATION'])
    assert.equal(transition(id, state), state);
  const body = write('proposal-v2-body.md', proposalBody());
  const revision = run('report', id, '--kind', 'proposal', '--body-file', body, '--created-by', 'PRESIDENT', '--reason', 'Incorporate Shoura revision request');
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
  assertRun(run('report', id, '--kind', 'plan', '--body-file', revisionPlan), 0, 'revised Shoura plan creation failed');
  transition(id, 'SHOURA_VOTING');
  const shouraVotes = JSON.parse(run('status', id).stdout).state.panels.shoura;
  const revisionShouraDir = writeVotes(id, 'revision-shoura-votes', shouraVotes, 'APPROVE', null, 2);
  const shouraTally = run('tally', id, '--panel', 'shoura', '--dir', revisionShouraDir, '--objections', 'none');
  assert.equal(JSON.parse(shouraTally.stdout).result, 'PASS', shouraTally.stdout);
  transition(id, 'SHOURA_APPROVED');
  transition(id, 'AUTHORITY');
  assert.equal(JSON.parse(run('status', id).stdout).state.state, 'AUTHORITY');
});

test('Congress rejection and tied votes cannot advance to Shoura', () => {
  const rejectedId = createProposal();
  startCongress(rejectedId);
  const congress = JSON.parse(run('status', rejectedId).stdout).state.panels.congress;
  const rejectedDir = writeVotes(rejectedId, 'rejected-votes', congress, 'REJECT');
  transition(rejectedId, 'CONGRESS_VOTING');
  const rejected = run('tally', rejectedId, '--panel', 'congress', '--dir', rejectedDir, '--objections', 'none');
  assert.equal(JSON.parse(rejected.stdout).result, 'REJECT');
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

test('Shoura rejection cannot reach the Executive Authority', () => {
  const id = createProposal();
  assertRun(run('run', id, '--command', process.execPath, '--args', '[]'), 1, 'unapproved proposal executed');
  prepareShoura(id);
  const shoura = JSON.parse(run('status', id).stdout).state.panels.shoura;
  const shouraDir = path.join('.lx-congress', 'records', 'proposals', id, 'rejection-votes');
  shoura.forEach((agent, index) => write(path.join(shouraDir, `${agent}.md`), voteFile(index < 3 ? 'APPROVE' : 'REJECT')));
  const partialTally = run('tally', id, '--panel', 'shoura', '--dir', shouraDir, '--objections', 'none');
  assert.equal(JSON.parse(partialTally.stdout).result, 'NO_DECISION', 'three of four Shoura approvals passed');
  shoura.forEach((agent) => write(path.join(shouraDir, `${agent}.md`), voteFile('REJECT')));
  const tally = run('tally', id, '--panel', 'shoura', '--dir', shouraDir, '--objections', 'none');
  assert.equal(JSON.parse(tally.stdout).result, 'REJECT');
  transition(id, 'SHOURA_REJECTED');
  assertRun(run('state', id, '--to', 'AUTHORITY'), 1, 'rejected proposal reached execution');
});

test('final completion requires interactive Presidential acceptance', () => {
  const id = createProposal('simple');
  authorizeAuthority(id);
  const task = run('task', id, 'add', '--task-id', 'T-1', '--owner', 'developer', '--text', 'Implement the approved behavior and verify its acceptance criteria.', '--files', 'src/feature.mjs');
  assertRun(task, 0, 'Authority task creation failed');
  assertRun(run('task', id, 'add', '--task-id', 'T-OVERLAP', '--owner', 'developer', '--text', 'Change files in this parent directory and validate the result.', '--files', 'src'), 1, 'overlapping task ownership passed');
  assertRun(run('task', id, 'start', 'T-1'), 0, 'Authority task did not start');
  const taskTest = write('task.test.mjs', "import test from 'node:test'; import assert from 'node:assert/strict'; test('task output', () => assert.equal('approved', 'approved'));\n");
  const implementation = run('run', id, '--command', process.execPath, '--args', JSON.stringify(['--test', taskTest]), '--task', 'T-1');
  assertRun(implementation, 0, 'approved task execution failed');
  const implementationRecord = JSON.parse(implementation.stdout);
  assertRun(run('task', id, 'complete', 'T-1', '--execution', implementationRecord.id), 0, 'task completion lacked evidence');
  assert.equal(JSON.parse(run('status', id).stdout).state.tasks[0].status, 'COMPLETED');
  transition(id, 'QA_VALIDATION');
  const qaExecution = runQaTest(id);
  assertRun(qaExecution, 0, 'QA test command failed');
  const qaRecord = JSON.parse(qaExecution.stdout);
  write('qa-pass.md', qaReport('| Unit tests | PASS | EXECUTION:' + qaRecord.id + ' |', [qaLine(id, qaRecord)]));
  const qa = run('check', 'qa-pass.md', '--qa', '--id', id);
  assertRun(qa, 0, 'valid QA evidence failed');
  assert.equal(transition(id, 'AUTHORITY_REVIEW'), 'AUTHORITY_REVIEW');
  assert.equal(transition(id, 'IMPLEMENTATION_REVIEW'), 'IMPLEMENTATION_REVIEW');
  const reviewRoot = path.join('.lx-congress', 'records', 'proposals', id, 'shoura-review');
  const criteria = proposalBody().match(/^## Acceptance criteria\n([\s\S]*?)\n## Expected results/m)[1].split('\n').filter((line) => line.startsWith('- ')).map((line) => line.slice(2));
  for (const member of JSON.parse(run('status', id).stdout).state.panels.shoura)
    write(path.join(reviewRoot, `${member}.md`), `DECISION: VERIFIED\nIMPLEMENTED: All acceptance criteria pass recorded QA.\nNOT_IMPLEMENTED: None.\nPARTIALLY_IMPLEMENTED: None.\nDEVIATIONS: None.\nFAILED_TESTS: None.\nEVIDENCE: Delivery report and passing QA record.\nREMAINING_RISKS: Runtime cannot authenticate local report authors.\nREQUIRED_CORRECTIONS: None.\nFINAL_RECOMMENDATION: Accept implementation.\n${criteria.map((criterion) => `| ${criterion} | IMPLEMENTED | Evidence: delivery report and passing QA |`).join('\n')}\n`);
  assertRun(run('review', id, '--dir', reviewRoot), 0, 'independent Shoura implementation review failed');
  assert.equal(transition(id, 'PRESIDENT_ACCEPTANCE'), 'PRESIDENT_ACCEPTANCE');
  const delivery = write('delivery.md', 'Implementation task completed. QA ran the recorded passing command. Presidential acceptance remains pending.\n');
  const report = run('report', id, '--kind', 'delivery', '--body-file', delivery);
  assertRun(report, 0, 'final delivery report failed');
  assert.ok(fs.existsSync(path.join(temp, JSON.parse(report.stdout).file)));
  assertRun(run('state', id, '--to', 'COMPLETED'), 1, 'completion without acceptance passed');
  assertRun(run('state', id, '--to', 'COMPLETED', '--acceptance', 'ACCEPT', '--actor', 'PRESIDENT'), 1, 'caller-supplied acceptance passed without a console');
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
  write(path.join(selfReportedDir, 'security-reviewer.md'), voteFile('APPROVE') + 'BLOCKER[security]: unverified claim\n');
  const unverified = run('tally', secondId, '--panel', 'shoura', '--dir', selfReportedDir, '--objections', 'none');
  assert.equal(JSON.parse(unverified.stdout).result, 'PASS');
});

test('failed Authority tasks record retry state and stop after two retries', () => {
  const id = createProposal('simple');
  authorizeAuthority(id);
  assertRun(run('task', id, 'add', '--task-id', 'T-RETRY', '--owner', 'developer', '--text', 'Implement the approved work and preserve the assigned file boundary.', '--files', 'src/retry.mjs'), 0);
  assertRun(run('task', id, 'start', 'T-RETRY'), 0);
  const failedFile = write('retry-fail.test.mjs', "import test from 'node:test'; test('failure', () => { throw new Error('expected failure'); });\n");
  const failed = run('run', id, '--command', process.execPath, '--args', JSON.stringify(['--test', failedFile]), '--task', 'T-RETRY');
  assertRun(failed, 1, 'failed task command returned success');
  assert.equal(JSON.parse(run('status', id).stdout).state.tasks[0].status, 'FAILED');
  assertRun(run('task', id, 'retry', 'T-RETRY'), 0);
  assertRun(run('task', id, 'start', 'T-RETRY'), 0);
  const passFile = write('retry-pass.test.mjs', "import test from 'node:test'; import assert from 'node:assert/strict'; test('pass', () => assert.ok(true));\n");
  const passed = run('run', id, '--command', process.execPath, '--args', JSON.stringify(['--test', passFile]), '--task', 'T-RETRY');
  assertRun(passed, 0, 'retry test command failed');
  const passedRecord = JSON.parse(passed.stdout);
  assertRun(run('task', id, 'complete', 'T-RETRY', '--execution', passedRecord.id), 0);
  assertRun(run('task', id, 'retry', 'T-RETRY'), 1, 'completed task accepted retry');
});
