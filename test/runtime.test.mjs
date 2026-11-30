import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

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
const createProposal = () => {
  const created = run('new', 'Test proposal', '--tier', 'complex');
  assertRun(created, 0, 'proposal creation failed');
  return JSON.parse(created.stdout).id;
};
const transition = (id, state) => {
  const result = run('state', id, '--to', state);
  assertRun(result, 0, 'state transition failed');
  return JSON.parse(result.stdout).state;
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
    'QUESTION 1: Which API migration checks prove account data remains consistent, and how will rollback restore state if writes fail?\nQUESTION 2: How will rollback restore account state if concurrent API migration writes fail?\n'
  );
  result = run('check', '--dir', 'questions', '--expect', 'product-analyst', '--questions', '--context-file', 'idea.md');
  assertRun(result, 1, 'multi-part question unexpectedly passed');

  write(
    'questions/product-analyst.md',
    'QUESTION 1: Which API migration checks prove account data remains consistent during concurrent updates and rollback?\nQUESTION 2: How can API migration checks prove account data consistency during concurrent updates and rollback?\n'
  );
  result = run('check', '--dir', 'questions', '--expect', 'product-analyst', '--questions', '--context-file', 'idea.md');
  assertRun(result, 1, 'repetitive questions unexpectedly passed');
  assert.ok(JSON.parse(result.stdout).results[0].problems.some((problem) => problem.includes('overlap')));

  write(
    'questions/product-analyst.md',
    'QUESTION 1: Which migration policy matters if systems change?\nQUESTION 2: What risk matters if systems change?\n'
  );
  result = run('check', '--dir', 'questions', '--expect', 'product-analyst', '--questions', '--context-file', 'idea.md');
  assertRun(result, 1, 'generic low-context questions unexpectedly passed');

  write(
    'questions/product-analyst.md',
    'QUESTION 1: Which API migration checks prove account data remains consistent during concurrent updates and rollback?\nQUESTION 2: How will rollback restore account state if concurrent API migration writes fail?\nQUESTION 3: What acceptance measure detects data loss?\n'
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
    'QUESTION 1: Which API migration checks prove account data remains consistent during concurrent updates and rollback?\nQUESTION 2: How will rollback restore account state if concurrent API migration writes fail?\n'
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

test('vote tally requires evidence, reasoning, objection resolutions, and preserves threshold rules', () => {
  const id = createProposal();
  const voteDir = 'votes';
  const vote = (
    decision,
    addressed = 'OBJECTIONS_ADDRESSED: AR-02',
    resolution = 'OBJECTION_RESOLUTION: AR-02 - RESOLVED: Add rollback verification and preserve account migration state | EVIDENCE_REF: tests/migration.test.mjs#rollback'
  ) =>
    `DECISION: ${decision}\nJUSTIFICATION: Approve because migration rollback checks protect account data integrity.\nEVIDENCE: The rollback test covers concurrent update recovery.\nEVIDENCE_REF: tests/migration.test.mjs#rollback\n${addressed}\n${resolution}\n`;
  for (const agent of [
    'product-analyst',
    'software-architect',
    'senior-engineer',
    'security-reliability',
    'devils-advocate',
  ])
    write(`${voteDir}/${agent}.md`, vote('APPROVE'));
  write(
    `${voteDir}/devils-advocate.md`,
    'DECISION: APPROVE\nJUSTIFICATION: Looks good.\nEVIDENCE: The plan says so.\nOBJECTIONS_ADDRESSED: AR-02\n'
  );
  let result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'AR-02');
  assertRun(result, 0, 'vote tally execution failed');
  assert.equal(JSON.parse(result.stdout).result, 'INCOMPLETE');

  write(
    `${voteDir}/devils-advocate.md`,
    'DECISION: APPROVE\nJUSTIFICATION: The vote is supported by detailed migration considerations and thorough review of the proposal.\nEVIDENCE: The plan contains many relevant and convincing statements about migration safety and system quality.\nEVIDENCE_REF: the proposal\nOBJECTIONS_ADDRESSED: AR-02\nOBJECTION_RESOLUTION: AR-02 - RESOLVED: The concern is considered in the review and adequately addressed by the plan.\n'
  );
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'AR-02');
  assert.equal(JSON.parse(result.stdout).result, 'INCOMPLETE');
  assert.ok(JSON.parse(result.stdout).invalid[0].problems.some((problem) => problem.includes('EVIDENCE_REF')));

  write(`${voteDir}/devils-advocate.md`, vote('REJECT', 'OBJECTIONS_ADDRESSED: none', ''));
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'AR-02');
  assert.equal(JSON.parse(result.stdout).result, 'INCOMPLETE');

  for (const agent of [
    'product-analyst',
    'software-architect',
    'senior-engineer',
    'security-reliability',
    'devils-advocate',
  ])
    write(`${voteDir}/${agent}.md`, vote('APPROVE'));
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'AR-02');
  assert.equal(JSON.parse(result.stdout).result, 'PASS');
  assert.equal(run('tally', id, '--panel', 'congress', '--dir', voteDir).status, 1);
});

test('QA gate fails if any required command fails, even when another passes', () => {
  const id = createProposal();
  write('logs/pass.log', 'pass');
  write('logs/fail.log', 'failure');
  write(
    'qa.md',
    'DECISION: PASS\nFINDINGS: all checks\nRISKS: none\nRECOMMENDATIONS: none\nREQUIRED_ACTIONS: none\n| Criterion | Result | Evidence |\n| --- | --- | --- |\n| Unit tests | PASS | logs/pass.log |\nCMD: npm test | EXIT: 0 | LOG: logs/pass.log\nCMD: npm run lint | EXIT: 1 | LOG: logs/fail.log\n'
  );
  const result = run('check', 'qa.md', '--qa', '--id', id);
  assertRun(result, 1, 'failed QA unexpectedly passed');
  const report = JSON.parse(result.stdout).results[0];
  assert.equal(report.ok, false);
  assert.ok(report.problems.some((problem) => problem.includes('command exited 1')));
  assert.equal(JSON.parse(run('status', id).stdout).state.qaRecords[0].result, 'FAIL');
});

test('QA gate rejects missing logs, malformed command records, and failed acceptance criteria', () => {
  const cases = [
    {
      name: 'missing log',
      command: 'CMD: npm test | EXIT: 0 | LOG: logs/missing.log',
      criterion: '| Unit tests | PASS | logs/missing.log |',
      expected: 'LOG file missing',
    },
    {
      name: 'malformed command record',
      command: 'CMD: npm test | EXIT: zero | LOG: logs/pass.log',
      criterion: '| Unit tests | PASS | logs/pass.log |',
      expected: 'malformed CMD evidence line',
    },
    {
      name: 'failed acceptance criterion',
      command: 'CMD: npm test | EXIT: 0 | LOG: logs/pass.log',
      criterion: '| Unit tests | FAIL | logs/pass.log |',
      expected: 'acceptance criterion not passed',
    },
  ];
  write('logs/pass.log', 'test output');
  for (const entry of cases) {
    write(
      'qa-regression.md',
      `DECISION: PASS\nFINDINGS: test evidence\nRISKS: none\nRECOMMENDATIONS: none\nREQUIRED_ACTIONS: none\n${entry.criterion}\n${entry.command}\n`
    );
    const result = run('check', 'qa-regression.md', '--qa');
    assertRun(result, 1, `${entry.name} unexpectedly passed`);
    assert.ok(JSON.parse(result.stdout).results[0].problems.some((problem) => problem.includes(entry.expected)));
  }
});

test('workflow enforces transitions and Shoura rejection returns through revision to Congress', () => {
  const id = createProposal();
  const congress = [
    'product-analyst',
    'software-architect',
    'senior-engineer',
    'security-reliability',
    'devils-advocate',
  ];
  const shoura = ['architecture-reviewer', 'code-quality-reviewer', 'security-reviewer', 'feasibility-reviewer'];
  const voteFile = (decision, addressed = 'OBJECTIONS_ADDRESSED: none') =>
    `DECISION: ${decision}\nJUSTIFICATION: Approve because plan controls address implementation and recovery risks.\nEVIDENCE: The proposal defines measurable acceptance checks and recovery behavior.\nEVIDENCE_REF: proposal-v1.md#acceptance\n${addressed}\n`;
  assertRun(run('state', id, '--to', 'SHOURA_REVIEW'), 1, 'illegal transition unexpectedly passed');
  for (const state of ['CONGRESS_DELIBERATION', 'CONGRESS_VOTING']) {
    assert.equal(transition(id, state), state);
  }
  for (const agent of congress) write(`congress-votes/${agent}.md`, voteFile('APPROVE'));
  let result = run('tally', id, '--panel', 'congress', '--dir', 'congress-votes', '--objections', 'none');
  assert.equal(JSON.parse(result.stdout).result, 'PASS');
  assert.equal(transition(id, 'SHOURA_REVIEW'), 'SHOURA_REVIEW');
  assert.equal(transition(id, 'SHOURA_VOTING'), 'SHOURA_VOTING');
  shoura.forEach((agent, index) =>
    write(`shoura-votes/${agent}.md`, voteFile(index < 2 ? 'APPROVE' : 'REQUEST_REVISION'))
  );
  result = run('tally', id, '--panel', 'shoura', '--dir', 'shoura-votes', '--objections', 'none');
  assert.equal(JSON.parse(result.stdout).result, 'FAIL');
  for (const state of ['SHOURA_REJECTED', 'REVISION_REQUIRED', 'CONGRESS_DELIBERATION'])
    assert.equal(transition(id, state), state);
  const status = JSON.parse(run('status', id).stdout);
  assert.equal(status.state.state, 'CONGRESS_DELIBERATION');
  assertRun(run('state', id, '--to', 'SHOURA_APPROVED'), 1, 'illegal transition unexpectedly passed');
});

test('final completion requires recorded passing QA and explicit Presidential acceptance', () => {
  const id = JSON.parse(run('new', 'Accepted QA test', '--tier', 'simple').stdout).id;
  assert.equal(transition(id, 'AUTHORITY'), 'AUTHORITY');
  assert.equal(transition(id, 'QA_VALIDATION'), 'QA_VALIDATION');
  write('logs/qa.log', 'all checks passed');
  write(
    'qa-pass.md',
    'DECISION: PASS\nFINDINGS: all checks passed\nRISKS: none\nRECOMMENDATIONS: none\nREQUIRED_ACTIONS: none\n| Criterion | Result | Evidence |\n| --- | --- | --- |\n| Unit tests | PASS | logs/qa.log |\nCMD: npm test | EXIT: 0 | LOG: logs/qa.log\n'
  );
  const qa = run('check', 'qa-pass.md', '--qa', '--id', id);
  assertRun(qa, 0, 'valid QA evidence failed');
  assert.equal(transition(id, 'AUTHORITY_REVIEW'), 'AUTHORITY_REVIEW');
  assert.equal(transition(id, 'PRESIDENT_ACCEPTANCE'), 'PRESIDENT_ACCEPTANCE');
  assertRun(run('state', id, '--to', 'COMPLETED'), 1, 'completion without acceptance passed');
  const completed = run('state', id, '--to', 'COMPLETED', '--acceptance', 'ACCEPT');
  assertRun(completed, 0, 'accepted delivery failed to complete');
});

test('Shoura vote threshold and blocker integrity remain enforced', () => {
  const id = createProposal();
  const voteDir = 'shoura-votes';
  for (const agent of ['architecture-reviewer', 'code-quality-reviewer', 'security-reviewer', 'feasibility-reviewer']) {
    write(
      `${voteDir}/${agent}.md`,
      `DECISION: APPROVE\nJUSTIFICATION: Approve because the design addresses architecture and operational concerns.\nEVIDENCE: The plan identifies dependencies, acceptance checks, and failure recovery steps.\nEVIDENCE_REF: proposal-v1.md#acceptance\nOBJECTIONS_ADDRESSED: none\n`
    );
  }
  write(
    `${voteDir}/security-reviewer.md`,
    `DECISION: APPROVE\nJUSTIFICATION: Approve because the design addresses security and data integrity concerns.\nEVIDENCE: The plan includes security review and data-loss recovery tests.\nEVIDENCE_REF: proposal-v1.md#security\nOBJECTIONS_ADDRESSED: none\nBLOCKER[security]: unresolved exposure\n`
  );
  const result = run('tally', id, '--panel', 'shoura', '--dir', voteDir, '--objections', 'none');
  assert.equal(JSON.parse(result.stdout).result, 'BLOCKED');
});
