import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test as nodeTest } from 'node:test';
import { fileURLToPath } from 'node:url';
import { evaluateCompliance } from '../core/runtime/compliance.mjs';

const bunTest = process.versions.bun ? (await import('bun:test')).test : null;
const test = process.versions.bun ? (name, callback) => bunTest(name, callback, 30000) : nodeTest;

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
const issueToken = (id, agent, roundId = null) => {
  const args = ['session', 'issue', id, '--agent', agent];
  if (roundId) args.push('--round', roundId);
  const res = run(...args);
  assertRun(res, 0, `session issue failed for ${agent}`);
  return JSON.parse(res.stdout).token;
};
const sealState = (id, st) => {
  const key = fs.readFileSync(path.join(temp, '.lx-congress', 'records', 'proposals', id, '.runtime-key'), 'utf8').trim();
  const { integrity: _integrity, ...payload } = st;
  st.integrity = { algorithm: 'HMAC-SHA256', digest: createHmac('sha256', key).update(JSON.stringify(payload)).digest('hex'), sealedAt: st.updatedAt || new Date().toISOString() };
  return st;
};
const seedCongressRound = (id) => {
  const statePath = path.join(temp, '.lx-congress', 'records', 'proposals', id, 'state.json');
  const st = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  const round = st.rounds.at(-1);
  const focusByAgent = {
    'product-analyst': 'user acceptance criteria, scope boundaries, and rollback expectations',
    'software-architect': 'transactional boundaries, module interfaces, and state consistency',
    'senior-engineer': 'concurrency edge cases, error recovery paths, and testability',
    'security-reliability': 'authorization checks, audit trail integrity, and failure containment',
    'devils-advocate': 'hidden assumptions, partial-failure modes, and alternative designs',
  };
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
    write(file, `MAIN_POSITION: ${agentId} evaluates ${focusByAgent[agentId] || agentId} independently.\nASSUMPTIONS: Existing account migration behavior for ${agentId} is represented by tests.\nEVIDENCE: Proposal acceptance criteria describe rollback verification for ${focusByAgent[agentId] || agentId}.\nRISKS: Concurrent writes may expose data loss in ${focusByAgent[agentId] || agentId}.\n`);
    const absoluteFile = path.join(temp, file);
    st.analyses.push({ id: `A-${agentId}-${round.number}`, roundId: round.id, agentId, proposalVersion: st.version, file: file.replaceAll('\\', '/'), digest: createHash('sha256').update(fs.readFileSync(absoluteFile)).digest('hex') });
  }
  fs.writeFileSync(statePath, JSON.stringify(sealState(id, st), null, 2) + '\n');
};
const planBody = () => `# Execution plan\n\n## Objective\nPreserve account data through migration failures.\n\n## Scope\nMigration and rollback code only.\n\n## Functional requirements\nPreserve account data and restore failed writes.\n\n## Non-functional requirements\nMaintain service latency.\n\n## Security requirements\nEnforce migration authorization.\n\n## Task breakdown\nOne task for migration and one for rollback verification.\n\n## Dependencies\nExisting storage API.\n\n## Expected files\nMigration module and tests.\n\n## Implementation sequence\nImplement rollback, then verify.\n\n## Risks\nConcurrent writes may race.\n\n## Tests\nRun migration and rollback tests.\n\n## Acceptance criteria\n- The proposal preserves account data and verifies rollback behavior.\n\n## Verification procedures\nRun the linked test suite.\n\n## Rollback procedures\nRestore previous migration version.\n\n## Stop conditions\nStop on data loss or failed rollback.\n\n## Constraints\nUse current dependencies.\n\n## Outstanding obligations\nShoura reviews final implementation.\n`;



const createProposal = (tier = 'complex') => {
  const created = run('new', 'Test proposal', '--tier', tier);
  assertRun(created, 0, 'proposal creation failed');
  const id = JSON.parse(created.stdout).id;
  const body = write('proposal-body.md', proposalBody());
  const proposal = run('report', id, '--kind', 'proposal', '--actor', 'PRESIDENT', '--body-file', body);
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
const voteFile = (decision, objection = null, version = 1, agent = 'agent', token = '') =>
  `DECISION: ${decision}\n${token ? `AGENT_TOKEN: ${token}\n` : ''}MAIN_POSITION: From ${agent} perspective, the current proposal meets the defined acceptance needs with bounded implementation scope.\nASSUMPTIONS: Existing account data behavior reviewed by ${agent} matches the repository evidence.\nSTRONGEST_COUNTERARGUMENT: Concurrent writes could still expose a migration failure not covered by current evidence.\nDECISION_CHANGING_EVIDENCE: A reproducible data-loss case identified by ${agent} would change this vote to reject pending a fix.\nSUPPORTING_EVIDENCE: The proposal defines acceptance checks and rollback behavior for account data.\nRISKS_AND_LIMITATIONS: Runtime checks cannot prove host isolation or semantic correctness of every test.\nJUSTIFICATION: ${agent} votes to approve because the proposal addresses the stated risks and required behavior.\nEVIDENCE: The proposal defines acceptance checks and rollback behavior for account data.\nEVIDENCE_CLASSIFICATION: TECHNICAL_OPINION\nEVIDENCE_REF: report/proposal-v${version}.md#Acceptance criteria\nEVIDENCE_QUOTE: \"The proposal preserves account data and verifies rollback behavior.\"\nOBJECTIONS_ADDRESSED: ${objection ? objection.id : 'none'}\n${objection ? `OBJECTION_RESOLUTION: ${objection.id} - ${objection.status === 'OPEN' ? 'UNRESOLVED' : 'RESOLVED'}: The proposal preserves account data and verifies rollback behavior. | EVIDENCE_REF: report/proposal-v${version}.md#Acceptance criteria | EVIDENCE_QUOTE: \"The proposal preserves account data and verifies rollback behavior.\"\n` : ''}`;
const writeVotes = (id, directory, agents, decision, objection = null, version = 1) => {
  const folder = path.join('.lx-congress', 'records', 'proposals', id, directory);
  for (const agent of agents) {
    const token = issueToken(id, agent);
    write(path.join(folder, `${agent}.md`), voteFile(decision, objection, version, agent, token));
  }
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
  const shouraAgent = JSON.parse(run('status', id).stdout).state.panels.shoura[0];
  const token = issueToken(id, shouraAgent);
  assertRun(run('report', id, '--kind', 'plan', '--actor', shouraAgent, '--token', token, '--body-file', body), 0, 'Shoura plan creation failed');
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
const runQaTest = (id, file = 'qa.test.mjs', task = null) => {
  const testFile = write(file, "import test from 'node:test'; import assert from 'node:assert/strict'; test('runtime test', () => assert.equal(1 + 1, 2));\n");
  const testArgs = process.versions.bun ? ['test', testFile] : ['--test', testFile];
  const token = issueToken(id, 'qa-engineer');
  const args = ['run', id, '--actor', 'qa-engineer', '--token', token, '--command', process.execPath, '--args', JSON.stringify(testArgs)];
  if (task) args.push('--task', task);
  return run(...args);
};
const qaLine = (id, record) => {
  const execution = JSON.parse(fs.readFileSync(path.join(temp, record.file), 'utf8'));
  const command = [execution.command, ...execution.args].join(' ');
  return `CMD: ${command} | EXECUTION: ${record.id} | LOG: ${record.file}`;
};
const qaReport = (criteria, commands, decision = 'PASS') => {
  const evidenceId = criteria.match(/EXECUTION:([0-9a-f-]{36})/i)?.[1] || '00000000-0000-0000-0000-000000000000';
  return `DECISION: ${decision}\nMAIN_POSITION: Validation result follows the captured runtime test outcomes.\nASSUMPTIONS: The recorded command is the required test for the approved acceptance criteria.\nSTRONGEST_COUNTERARGUMENT: Passing tests may miss behavior outside the exercised cases.\nDECISION_CHANGING_EVIDENCE: Any nonzero required command changes the result to FAIL.\nSUPPORTING_EVIDENCE: Runtime execution records contain captured stdout, stderr, and exit codes.\nRISKS_AND_LIMITATIONS: Local records do not prove isolation from the host operating system account.\nFINDINGS: recorded test evidence\nRISKS: no unverified claims\nRECOMMENDATIONS: none\nREQUIRED_ACTIONS: none\n${criteria}\n| The proposal preserves account data and verifies rollback behavior. | PASS | Verified runtime test pass for rollback behavior (${evidenceId ? `EXECUTION:${evidenceId}` : ''}) |\n${commands.join('\n')}\n`;
};


















export { assert, createHash, fs, os, path, spawnSync, fileURLToPath, evaluateCompliance };
export { root, runtime, temp, run, assertRun, write, proposalBody, seedCongressRound, planBody, createProposal, transition, startCongress, voteFile, writeVotes, passCongress, prepareShoura, authorizeAuthority, runQaTest, qaLine, qaReport, test, issueToken, sealState };
