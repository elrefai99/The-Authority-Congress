import { assert, fs, path, spawnSync, test, root, runtime, temp, run, assertRun, write, proposalBody, seedCongressRound, createProposal, transition, startCongress, voteFile, writeVotes, authorizeAuthority, issueToken } from './runtime-helpers.mjs';

const guard = path.join(root, 'core', 'runtime', 'guard.mjs');
const runGuard = (profile, payload) =>
  spawnSync(process.execPath, [guard, profile], {
    cwd: temp,
    input: JSON.stringify(payload),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: temp },
  });

test('Agent identity rejects forged, cross-agent, and tampered tokens', () => {
  const id = createProposal('simple');
  startCongress(id);
  const agents = JSON.parse(run('status', id).stdout).state.panels.congress;
  const dir = writeVotes(id, 'forged-votes', agents, 'APPROVE');
  transition(id, 'CONGRESS_VOTING');

  write(path.join(dir, `${agents[0]}.md`), voteFile('APPROVE', null, 1, agents[0], ''));
  let tally = JSON.parse(run('tally', id, '--panel', 'congress', '--dir', dir, '--objections', 'none').stdout);
  assert.equal(tally.result, 'INCOMPLETE');
  assert.match(tally.invalid[0].problems[0], /missing agent identity token/);

  const otherToken = issueToken(id, agents[1]);
  write(path.join(dir, `${agents[0]}.md`), voteFile('APPROVE', null, 1, agents[0], otherToken));
  tally = JSON.parse(run('tally', id, '--panel', 'congress', '--dir', dir, '--objections', 'none').stdout);
  assert.equal(tally.result, 'INCOMPLETE');
  assert.match(tally.invalid[0].problems[0], /does not match/);

  const validToken = issueToken(id, agents[0]);
  const tampered = validToken.slice(0, -4) + (validToken.endsWith('0000') ? 'ffff' : '0000');
  write(path.join(dir, `${agents[0]}.md`), voteFile('APPROVE', null, 1, agents[0], tampered));
  tally = JSON.parse(run('tally', id, '--panel', 'congress', '--dir', dir, '--objections', 'none').stdout);
  assert.equal(tally.result, 'INCOMPLETE');
  assert.match(tally.invalid[0].problems[0], /signature verification failed/);

  write(path.join(dir, `${agents[0]}.md`), voteFile('APPROVE', null, 1, agents[0], validToken));
  tally = JSON.parse(run('tally', id, '--panel', 'congress', '--dir', dir, '--objections', 'none').stdout);
  assert.equal(tally.result, 'PASS');
  assert.equal(tally.identityVerification, 'HMAC_ATTESTED');
});

test('State integrity detects and rejects unauthorized state.json tampering', () => {
  const id = createProposal('simple');
  const statePath = path.join(temp, '.lx-congress', 'records', 'proposals', id, 'state.json');
  const tampered = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  tampered.approvals.congress = { status: 'APPROVED', proposalVersion: 1 };
  fs.writeFileSync(statePath, JSON.stringify(tampered, null, 2) + '\n');
  const res = run('status', id);
  assertRun(res, 1, 'tampered state.json was accepted');
  assert.match(res.stderr, /state integrity verification failed/);
});

test('Command execution allowlist blocks shells, eval flags, and dangerous git subcommands', () => {
  const id = createProposal('simple');
  authorizeAuthority(id);
  const managerToken = issueToken(id, 'authority-manager');
  const devToken = issueToken(id, 'developer-1');
  assertRun(run('task', id, 'add', '--actor', 'authority-manager', '--token', managerToken, '--task-id', 'T-ALLOW', '--owner', 'developer-1', '--text', 'Implement isolated module and verify strict command allowlist.', '--files', 'src/allow.mjs'), 0);
  assertRun(run('task', id, 'start', 'T-ALLOW', '--actor', 'developer-1', '--token', devToken), 0);

  const shellRun = run('run', id, '--actor', 'developer-1', '--token', devToken, '--task', 'T-ALLOW', '--command', 'bash', '--args', JSON.stringify(['-c', 'echo hi']));
  assertRun(shellRun, 1);
  assert.match(shellRun.stderr, /blocked by command allowlist/);

  const evalRun = run('run', id, '--actor', 'developer-1', '--token', devToken, '--task', 'T-ALLOW', '--command', process.execPath, '--args', JSON.stringify(['-e', 'process.exit(0)']));
  assertRun(evalRun, 1);
  assert.match(evalRun.stderr, /blocked by command allowlist/);

  const gitPush = run('run', id, '--actor', 'developer-1', '--token', devToken, '--task', 'T-ALLOW', '--command', 'git', '--args', JSON.stringify(['push']));
  assertRun(gitPush, 1);
  assert.match(gitPush.stderr, /blocked by command allowlist/);
});

test('Execution isolation blocks protected paths in guard.mjs and strips secret env in lx.mjs', () => {
  const keyGuard = runGuard('developer-1', { tool_name: 'Write', tool_input: { file_path: '.lx-congress/records/proposals/LX-2026-001/.runtime-key' } });
  assert.equal(keyGuard.status, 2);
  const cmdGuard = runGuard('developer-1', { tool_name: 'Bash', tool_input: { command: 'cat .lx-congress/records/proposals/LX-2026-001/state.json' } });
  assert.equal(cmdGuard.status, 2);

  const id = createProposal('simple');
  authorizeAuthority(id);
  const managerToken = issueToken(id, 'authority-manager');
  const devToken = issueToken(id, 'developer-1');
  assertRun(run('task', id, 'add', '--actor', 'authority-manager', '--token', managerToken, '--task-id', 'T-ENV', '--owner', 'developer-1', '--text', 'Verify execution environment strips secrets and agent tokens.', '--files', 'src/env.mjs'), 0);
  assertRun(run('task', id, 'start', 'T-ENV', '--actor', 'developer-1', '--token', devToken), 0);
  const envCheck = write('check-env.mjs', 'if (process.env.LX_AGENT_TOKEN || process.env.SUPER_SECRET_KEY) process.exit(1);\n');
  const res = spawnSync(process.execPath, [runtime, 'run', id, '--actor', 'developer-1', '--token', devToken, '--task', 'T-ENV', '--command', process.execPath, '--args', JSON.stringify([envCheck])], {
    cwd: temp,
    encoding: 'utf8',
    env: { ...process.env, LX_ROOT: temp, LX_AGENT_TOKEN: devToken, SUPER_SECRET_KEY: 'top-secret' },
  });
  assertRun(res, 0, 'secret env vars leaked into child execution');
});

test('Evidence verification rejects semantic mismatches and QA rejects zero-test runs', () => {
  const id = createProposal('simple');
  startCongress(id);
  const agents = JSON.parse(run('status', id).stdout).state.panels.congress;
  const dir = writeVotes(id, 'semantic-votes', agents, 'APPROVE');
  transition(id, 'CONGRESS_VOTING');

  const token0 = issueToken(id, agents[0]);
  write(
    path.join(dir, `${agents[0]}.md`),
    voteFile('APPROVE', null, 1, agents[0], token0).replace(
      '\nEVIDENCE: The proposal defines acceptance checks and rollback behavior for account data.',
      '\nEVIDENCE: The proposal preserves account data across 99999 concurrent shards and verifies rollback behavior.'
    )
  );
  const tally = JSON.parse(run('tally', id, '--panel', 'congress', '--dir', dir, '--objections', 'none').stdout);
  assert.equal(tally.result, 'INCOMPLETE');
  assert.match(tally.invalid[0].problems[0], /SEMANTIC_MISMATCH/);

  const qaId = createProposal('simple');
  authorizeAuthority(qaId);
  const mToken = issueToken(qaId, 'authority-manager');
  const dToken = issueToken(qaId, 'developer-1');
  const qToken = issueToken(qaId, 'qa-engineer');
  const okScript = write('noop.mjs', 'process.exit(0);\n');
  assertRun(run('task', qaId, 'add', '--actor', 'authority-manager', '--token', mToken, '--task-id', 'T-QA', '--owner', 'developer-1', '--text', 'Implement work and verify QA rejects zero-test runs.', '--files', 'src/qa-check.mjs'), 0);
  assertRun(run('task', qaId, 'start', 'T-QA', '--actor', 'developer-1', '--token', dToken), 0);
  const devRun = JSON.parse(run('run', qaId, '--actor', 'developer-1', '--token', dToken, '--task', 'T-QA', '--command', process.execPath, '--args', JSON.stringify([okScript])).stdout);
  assertRun(run('task', qaId, 'complete', 'T-QA', '--actor', 'developer-1', '--token', dToken, '--execution', devRun.id), 0);
  transition(qaId, 'QA_VALIDATION');
  const emptyTest = write('empty.test.mjs', 'import test from "node:test"; test("skipped", { skip: true }, () => {});\n');
  const qaExec = JSON.parse(run('run', qaId, '--actor', 'qa-engineer', '--token', qToken, '--task', 'T-QA', '--command', process.execPath, '--args', JSON.stringify(process.versions.bun ? ['test', emptyTest] : ['--test', emptyTest])).stdout);
  write('qa-empty.md', `DECISION: PASS\nMAIN_POSITION: Claimed pass.\nASSUMPTIONS: None.\nSTRONGEST_COUNTERARGUMENT: Zero tests ran.\nDECISION_CHANGING_EVIDENCE: Failing or missing tests.\nSUPPORTING_EVIDENCE: Execution log.\nRISKS_AND_LIMITATIONS: None.\nFINDINGS: none\nRISKS: none\nRECOMMENDATIONS: none\nREQUIRED_ACTIONS: none\n| The proposal preserves account data and verifies rollback behavior. | PASS | Verified unit tests pass (EXECUTION:${qaExec.id}) |\nCMD: ${process.execPath} ${process.versions.bun ? 'test' : '--test'} ${emptyTest} | EXECUTION: ${qaExec.id} | LOG: ${qaExec.file}\n`);
  const qaCheck = run('check', 'qa-empty.md', '--qa', '--id', qaId);
  assertRun(qaCheck, 1, 'QA accepted execution with 0 passing tests');
});

test('Agent independence rejects near-duplicate analyses and votes', () => {
  const id = createProposal('simple');
  transition(id, 'CONGRESS_DELIBERATION');
  assertRun(run('round', id, 'congress'), 0);
  const agents = JSON.parse(run('status', id).stdout).state.panels.congress;
  const bodyA = 'MAIN_POSITION: Rollback must preserve account balances during concurrent migration failures.\nASSUMPTIONS: Storage supports atomic transactions across all migration steps.\nEVIDENCE: Proposal acceptance criteria explicitly require rollback verification.\nRISKS: Partial writes without locking may corrupt account balances.\n';
  const fileA = write('analysis-a.md', bodyA);
  const fileB = write('analysis-b.md', bodyA.replace('Partial writes', 'Concurrent writes'));
  assertRun(run('analysis', id, '--agent', agents[0], '--token', issueToken(id, agents[0]), '--body-file', fileA), 0);
  const dup = run('analysis', id, '--agent', agents[1], '--token', issueToken(id, agents[1]), '--body-file', fileB);
  assertRun(dup, 1, 'near-duplicate analysis was accepted');
  assert.match(dup.stderr, /too similar/);
});

test('Workflow tiers enforce distinct panel sizes and developer counts', () => {
  const simple = JSON.parse(run('new', 'Simple tier', '--tier', 'simple').stdout);
  const medium = JSON.parse(run('new', 'Medium tier', '--tier', 'medium').stdout);
  const complex = JSON.parse(run('new', 'Complex tier', '--tier', 'complex').stdout);
  assert.equal(simple.panels.congress.length, 3);
  assert.equal(simple.panels.shoura.length, 2);
  assert.equal(simple.panels.authority.developers.length, 1);
  assert.equal(medium.panels.congress.length, 4);
  assert.equal(medium.panels.shoura.length, 3);
  assert.equal(medium.panels.authority.developers.length, 2);
  assert.equal(complex.panels.congress.length, 5);
  assert.equal(complex.panels.shoura.length, 4);
  assert.equal(complex.panels.authority.developers.length, 4);
});
