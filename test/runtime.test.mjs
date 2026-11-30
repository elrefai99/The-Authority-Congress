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
const run = (...args) => spawnSync(process.execPath, [runtime, ...args], {
  cwd: temp,
  encoding: 'utf8',
  env: { ...process.env, LX_ROOT: temp },
});
const assertRun = (result, expected, message = '') => assert.equal(result.status, expected, `${message}\n${result.stderr || result.error || result.stdout || ''}`);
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
  let result = run('check', '--dir', 'questions', '--expect', 'product-analyst', '--questions', '--context-file', 'idea.md');
  assertRun(result, 1, 'invalid questions unexpectedly passed');
  assert.equal(JSON.parse(result.stdout).results[0].ok, false);

  write('questions/product-analyst.md', 'QUESTION 1: Which API migration checks prove account data remains consistent during concurrent updates and rollback?\nQUESTION 2: How will rollback restore account state if concurrent API migration writes fail?\n');
  result = run('check', '--dir', 'questions', '--expect', 'product-analyst', '--questions', '--context-file', 'idea.md');
  assertRun(result, 0, 'valid questions failed');
});

test('vote tally requires evidence, reasoning, objection resolutions, and preserves threshold rules', () => {
  const id = createProposal();
  const voteDir = 'votes';
  const vote = (decision, addressed = 'OBJECTIONS_ADDRESSED: AR-02', resolution = 'OBJECTION_RESOLUTION: AR-02 - Add rollback verification and preserve account migration state with evidence.') =>
    `DECISION: ${decision}\nJUSTIFICATION: This decision follows the migration rollback risk and its impact on account data integrity.\nEVIDENCE: The plan includes concurrent update checks and a rollback test for migration state.\n${addressed}\n${resolution}\n`;
  for (const agent of ['product-analyst', 'software-architect', 'senior-engineer', 'security-reliability', 'devils-advocate']) write(`${voteDir}/${agent}.md`, vote('APPROVE'));
  write(`${voteDir}/devils-advocate.md`, 'DECISION: APPROVE\nJUSTIFICATION: Looks good.\nEVIDENCE: The plan says so.\nOBJECTIONS_ADDRESSED: AR-02\n');
  let result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'AR-02');
  assertRun(result, 0, 'vote tally execution failed');
  assert.equal(JSON.parse(result.stdout).result, 'INCOMPLETE');

  write(`${voteDir}/devils-advocate.md`, vote('REJECT', 'OBJECTIONS_ADDRESSED: none', ''));
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'AR-02');
  assert.equal(JSON.parse(result.stdout).result, 'INCOMPLETE');

  for (const agent of ['product-analyst', 'software-architect', 'senior-engineer', 'security-reliability', 'devils-advocate']) write(`${voteDir}/${agent}.md`, vote('APPROVE'));
  result = run('tally', id, '--panel', 'congress', '--dir', voteDir, '--objections', 'AR-02');
  assert.equal(JSON.parse(result.stdout).result, 'PASS');
  assert.equal(run('tally', id, '--panel', 'congress', '--dir', voteDir).status, 1);
});

test('QA gate fails if any required command fails, even when another passes', () => {
  write('logs/pass.log', 'pass');
  write('logs/fail.log', 'failure');
  write('qa.md', 'DECISION: PASS\nFINDINGS: all checks\nRISKS: none\nRECOMMENDATIONS: none\nREQUIRED_ACTIONS: none\nCMD: npm test | EXIT: 0 | LOG: logs/pass.log\nCMD: npm run lint | EXIT: 1 | LOG: logs/fail.log\n');
  const result = run('check', 'qa.md', '--qa');
  assertRun(result, 1, 'failed QA unexpectedly passed');
  const report = JSON.parse(result.stdout).results[0];
  assert.equal(report.ok, false);
  assert.ok(report.problems.some((problem) => problem.includes('command exited 1')));
});

test('workflow enforces transitions and Shoura rejection returns through revision to Congress', () => {
  const id = createProposal();
  assertRun(run('state', id, '--to', 'SHOURA_REVIEW'), 1, 'illegal transition unexpectedly passed');
  for (const state of ['CONGRESS_DELIBERATION', 'CONGRESS_VOTING', 'SHOURA_REVIEW', 'SHOURA_VOTING', 'SHOURA_REJECTED', 'REVISION_REQUIRED', 'CONGRESS_DELIBERATION']) {
    assert.equal(transition(id, state), state);
  }
  const status = JSON.parse(run('status', id).stdout);
  assert.equal(status.state.state, 'CONGRESS_DELIBERATION');
  assertRun(run('state', id, '--to', 'SHOURA_APPROVED'), 1, 'illegal transition unexpectedly passed');
});

test('Shoura vote threshold and blocker integrity remain enforced', () => {
  const id = createProposal();
  const voteDir = 'shoura-votes';
  for (const agent of ['architecture-reviewer', 'code-quality-reviewer', 'security-reviewer', 'feasibility-reviewer']) {
    write(`${voteDir}/${agent}.md`, `DECISION: APPROVE\nJUSTIFICATION: The design addresses this reviewer's assigned architecture and operational concerns.\nEVIDENCE: The plan identifies dependencies, acceptance checks, and failure recovery steps.\nOBJECTIONS_ADDRESSED: none\n`);
  }
  write(`${voteDir}/security-reviewer.md`, `DECISION: APPROVE\nJUSTIFICATION: The design addresses security and data integrity concerns in its planned checks.\nEVIDENCE: The plan includes security review and data-loss recovery tests.\nOBJECTIONS_ADDRESSED: none\nBLOCKER[security]: unresolved exposure\n`);
  const result = run('tally', id, '--panel', 'shoura', '--dir', voteDir, '--objections', 'none');
  assert.equal(JSON.parse(result.stdout).result, 'BLOCKED');
});
