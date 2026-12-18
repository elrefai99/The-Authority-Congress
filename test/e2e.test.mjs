import { assert, fs, path, spawnSync, test, root, runtime, temp, run, assertRun, write, proposalBody, seedCongressRound, planBody, createProposal, transition, startCongress, voteFile, writeVotes, passCongress, prepareShoura, authorizeAuthority, runQaTest, qaLine, qaReport } from './runtime-helpers.mjs';

const testArgs = (file) => process.versions.bun ? ['test', file] : ['--test', file];

test('runtime execution records real QA output and rejects failed checks', () => {
  const id = createProposal('full');
  authorizeAuthority(id);
  const devOkTest = write('dev-ok.test.mjs', "import test from 'node:test'; import assert from 'node:assert/strict'; test('task check', () => assert.equal(1 + 1, 2));\n");
  const developers = ['developer-1', 'developer-2', 'developer-3', 'developer-4'];
  const taskIds = ['T-SETUP', 'T-2', 'T-3', 'T-4'];
  for (let index = 0; index < developers.length; index++)
    assertRun(run('task', id, 'add', '--actor', 'authority-manager', '--task-id', taskIds[index], '--owner', developers[index], '--text', 'Prepare approved implementation files and verify assigned acceptance criteria.', '--files', `src/setup-${index}.mjs`), 0);
  const developerRecords = [];
  for (let index = 0; index < developers.length; index++) {
    assertRun(run('task', id, 'start', taskIds[index], '--actor', developers[index]), 0);
    const taskResult = run('run', id, '--actor', developers[index], '--command', process.execPath, '--args', JSON.stringify(testArgs(devOkTest)), '--task', taskIds[index]);
    assertRun(taskResult, 0, `Developer task ${taskIds[index]} failed`);
    developerRecords.push(JSON.parse(taskResult.stdout));
    assertRun(run('task', id, 'complete', taskIds[index], '--actor', developers[index], '--execution', JSON.parse(taskResult.stdout).id), 0);
  }
  const taskExecution = developerRecords[0];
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
  transition(id, 'QA_VALIDATION');
  const passing = runQaTest(id, 'qa-primary.test.mjs', 'T-SETUP');
  assertRun(passing, 0, 'actual Node test command failed');
  const passingRecord = JSON.parse(passing.stdout);
  const pathResolvedCommand = run('run', id, '--actor', 'qa-engineer', '--task', 'T-SETUP', '--command', 'npm', '--args', JSON.stringify(['test']));
  assertRun(pathResolvedCommand, 1, 'PATH-resolved npm execution bypassed the executable allowlist');
  assert.match(pathResolvedCommand.stderr, /allowlist/);
  const symlinkTarget = path.resolve(temp, '..', `${path.basename(temp)}-${id}-linked-tests`);
  const symlinkPath = path.join(temp, `${id}-test-link`);
  fs.mkdirSync(symlinkTarget, { recursive: true });
  fs.writeFileSync(path.join(symlinkTarget, 'escape.test.mjs'), "import test from 'node:test'; test('outside test', () => {});\n");
  fs.symlinkSync(symlinkTarget, symlinkPath, 'junction');
  const linkedTest = path.relative(temp, path.join(symlinkPath, 'escape.test.mjs'));
  const symlinkCommand = run('run', id, '--actor', 'qa-engineer', '--task', 'T-SETUP', '--command', process.execPath, '--args', JSON.stringify(testArgs(linkedTest)));
  assertRun(symlinkCommand, 1, 'test symlink escaped the repository execution boundary');
  assert.match(symlinkCommand.stderr, /allowlist/);
  const failingFile = write('qa-fail.test.mjs', "import test from 'node:test'; test('failure', () => { throw new Error('expected failure'); });\n");
  const failing = run('run', id, '--actor', 'qa-engineer', '--task', 'T-SETUP', '--command', process.execPath, '--args', JSON.stringify(testArgs(failingFile)));
  assertRun(failing, 1, 'failing test command returned success');
  const failingRecord = JSON.parse(failing.stdout);
  write(
    'qa-fail.md',
    qaReport('| Unit tests | PASS | EXECUTION:' + passingRecord.id + ' |', [qaLine(id, passingRecord), qaLine(id, failingRecord)])
  );
  const result = run('check', 'qa-fail.md', '--qa', '--id', id);
  assertRun(result, 1, 'QA with a failed command unexpectedly passed');
  const failedQaFile = path.join(temp, '.lx-congress', 'records', 'proposals', id, 'authority', 'qa', 'report-01.md');
  assert.ok(fs.existsSync(failedQaFile), 'QA report was not persisted to the governance structure');
  assert.match(fs.readFileSync(failedQaFile, 'utf8'), /Runtime verification/);
  assert.equal(JSON.parse(run('status', id).stdout).state.qaRecords[0].result, 'FAIL');
  transition(id, 'QA_FAILED');
  transition(id, 'AUTHORITY');
  transition(id, 'QA_VALIDATION');
  const recovered = runQaTest(id, 'qa-recovered.test.mjs', 'T-SETUP');
  assertRun(recovered, 0, 'recovery QA command failed');
  const recoveredRecord = JSON.parse(recovered.stdout);
  const qaRecords = [recoveredRecord];
  for (const taskId of taskIds.slice(1)) {
    const result = runQaTest(id, `${taskId}.test.mjs`, taskId);
    assertRun(result, 0, `QA execution failed for ${taskId}`);
    qaRecords.push(JSON.parse(result.stdout));
  }
  write('qa-recovered.md', qaReport('| Unit tests | PASS | EXECUTION:' + recoveredRecord.id + ' |', qaRecords.map((record) => qaLine(id, record)), 'PASS', ['acceptance', 'integration', 'regression', 'security'].map((type, index) => [type, qaRecords[index].id])));
  assert.equal((fs.readFileSync(path.join(temp, 'qa-recovered.md'), 'utf8').match(/^VALIDATION:/gm) || []).length, 4);
  assertRun(run('check', 'qa-recovered.md', '--qa', '--id', id), 0, 'recovered QA evidence failed');
  for (let index = 0; index < taskIds.length; index++)
    assertRun(run('task', id, 'verify', taskIds[index], '--actor', 'qa-engineer', '--execution', qaRecords[index].id), 0, `QA did not independently verify ${taskIds[index]}`);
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

test('state records reject unauthorized tampering', () => {
  const id = createProposal();
  const statePath = path.join(temp, '.lx-congress', 'records', 'proposals', id, 'state.json');
  const altered = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  altered.state = 'SHOURA_APPROVED';
  altered.approvals = { congress: { status: 'APPROVED' }, shoura: { status: 'APPROVED' } };
  fs.writeFileSync(statePath, JSON.stringify(altered, null, 2) + '\n');
  const result = run('status', id);
  assertRun(result, 1, 'tampered governance state was accepted');
  assert.match(result.stderr, /state integrity verification failed/);
});

test('write guard blocks traversal and symlink escapes', () => {
  const guard = path.join(root, 'core', 'runtime', 'guard.mjs');
  const invoke = (target) => spawnSync(process.execPath, [guard, 'developer-1'], {
    cwd: temp,
    encoding: 'utf8',
    input: JSON.stringify({ cwd: temp, tool_name: 'Write', tool_input: { file_path: target } }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: temp },
  });
  assert.equal(invoke('../outside.txt').status, 2);
  const qaWrite = spawnSync(process.execPath, [guard, 'records'], {
    cwd: temp,
    encoding: 'utf8',
    input: JSON.stringify({ cwd: temp, tool_name: 'Write', tool_input: { file_path: 'src/qa-change.mjs' } }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: temp },
  });
  assert.equal(qaWrite.status, 2, 'QA write guard allowed source modification');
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
  fs.symlinkSync(outside, path.join(proposalDir, 'votes-link'), 'junction');
  const escapedVoteDirectory = run('tally', id, '--panel', 'congress', '--dir', path.join('.lx-congress', 'records', 'proposals', id, 'votes-link'), '--objections', 'none');
  assertRun(escapedVoteDirectory, 1, 'tally read votes from a directory symlink escaping proposal storage');
  assert.match(escapedVoteDirectory.stderr, /directory inside this proposal record|must be inside this proposal record/);
});

test('The Authority enforces its six roles, task ownership, and independent QA approval', () => {
  const id = createProposal('full');
  const changedProposal = write('manager-proposal.md', proposalBody('The proposal rejects manager-controlled scope changes.'));
  assertRun(run('report', id, '--kind', 'proposal', '--actor', 'authority-manager', '--body-file', changedProposal, '--created-by', 'PRESIDENT', '--reason', 'Manager scope edit'), 1, 'Manager changed approved scope');
  authorizeAuthority(id);
  const authority = JSON.parse(run('status', id).stdout).state.panels.authority;
  assert.equal(authority.manager, 'authority-manager');
  assert.deepEqual(authority.developers, ['developer-1', 'developer-2', 'developer-3', 'developer-4']);
  assert.equal(authority.qa, 'qa-engineer');
  assert.equal(Object.values(authority).flat().length, 6);
  assertRun(run('task', id, 'add', '--actor', 'developer-1', '--task-id', 'T-INVALID', '--owner', 'developer-1', '--text', 'Implement assigned work and verify acceptance evidence.', '--files', 'src/invalid.mjs'), 1, 'Developer changed task ownership');
  assertRun(run('task', id, 'add', '--actor', 'authority-manager', '--task-id', 'T-1', '--owner', 'developer-1', '--text', 'Implement assigned work and verify acceptance evidence.', '--files', 'src/owned-dir'), 0);
  const taskRecordRoot = path.join(temp, '.lx-congress', 'records', 'proposals', id);
  assert.ok(fs.existsSync(path.join(taskRecordRoot, 'authority', 'manager', 'task-01.md')));
  assert.ok(fs.existsSync(path.join(taskRecordRoot, 'authority', 'developers', 'developer-1', 'task-01.md')));
  assertRun(run('task', id, 'start', 'T-1', '--actor', 'authority-manager'), 1, 'Manager started implementation task');
  assertRun(run('task', id, 'start', 'T-1', '--actor', 'developer-2'), 1, 'another Developer took task ownership');
  const ownedLink = path.join(temp, 'src', 'owned-dir');
  const unownedDir = path.join(temp, 'src', 'unowned-dir');
  fs.mkdirSync(unownedDir, { recursive: true });
  fs.symlinkSync(unownedDir, ownedLink, 'junction');
  assertRun(run('task', id, 'start', 'T-1', '--actor', 'developer-1'), 0);
  const guard = path.join(root, 'core', 'runtime', 'guard.mjs');
  const symlinkWrite = spawnSync(process.execPath, [guard, 'developer-1'], {
    cwd: temp,
    encoding: 'utf8',
    input: JSON.stringify({ cwd: temp, tool_name: 'Write', tool_input: { file_path: 'src/owned-dir/escape.mjs' } }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: temp },
  });
  assert.equal(symlinkWrite.status, 2, 'developer ownership guard followed a symlink beyond its assigned directory');
  assertRun(run('run', id, '--actor', 'developer-2', '--command', process.execPath, '--args', JSON.stringify(['-e', 'process.exit(0)']), '--task', 'T-1'), 1, 'unassigned Developer executed task');
  const implementationTest = write('implementation.test.mjs', "import test from 'node:test'; import assert from 'node:assert/strict'; test('implementation check', () => assert.equal(2 + 2, 4));\n");
  const implementation = run('run', id, '--actor', 'developer-1', '--command', process.execPath, '--args', JSON.stringify(testArgs(implementationTest)), '--task', 'T-1');
  assertRun(implementation, 0);
  const executionId = JSON.parse(implementation.stdout).id;
  assertRun(run('task', id, 'complete', 'T-1', '--actor', 'authority-manager', '--execution', executionId), 1, 'Manager approved Developer work');
  assertRun(run('task', id, 'complete', 'T-1', '--actor', 'developer-1', '--execution', executionId), 0);
  assert.equal(JSON.parse(run('status', id).stdout).state.tasks[0].status, 'READY_FOR_QA');
  assertRun(run('task', id, 'verify', 'T-1', '--actor', 'developer-1', '--execution', executionId), 1, 'Developer approved own work');
  assertRun(run('run', id, '--actor', 'qa-engineer', '--command', process.execPath, '--args', JSON.stringify(['-e', 'process.exit(0)']), '--task', 'T-1'), 1, 'QA ran a non-test command');
});

test('final completion requires interactive Presidential acceptance', () => {
  const id = createProposal('full');
  authorizeAuthority(id);
  const taskIds = ['T-1', 'T-2', 'T-3', 'T-4'];
  const developers = ['developer-1', 'developer-2', 'developer-3', 'developer-4'];
  const task = run('task', id, 'add', '--actor', 'authority-manager', '--task-id', 'T-1', '--owner', 'developer-1', '--text', 'Implement the approved behavior and verify its acceptance criteria.', '--files', 'src/feature.mjs');
  assertRun(task, 0, 'Authority task creation failed');
  for (let index = 1; index < developers.length; index++)
    assertRun(run('task', id, 'add', '--actor', 'authority-manager', '--task-id', taskIds[index], '--owner', developers[index], '--text', 'Implement assigned behavior and verify its acceptance criteria.', '--files', `src/feature-${index}.mjs`), 0);
  assertRun(run('task', id, 'add', '--actor', 'authority-manager', '--task-id', 'T-OVERLAP', '--owner', 'developer-2', '--text', 'Change files in this parent directory and validate the result.', '--files', 'src'), 1, 'duplicate developer task ownership passed');
  assertRun(run('task', id, 'start', 'T-1', '--actor', 'developer-1'), 0, 'Authority task did not start');
  const taskTest = write('task.test.mjs', "import test from 'node:test'; import assert from 'node:assert/strict'; test('task output', () => assert.equal('approved', 'approved'));\n");
  const implementation = run('run', id, '--actor', 'developer-1', '--command', process.execPath, '--args', JSON.stringify(testArgs(taskTest)), '--task', 'T-1');
  assertRun(implementation, 0, 'approved task execution failed');
  const implementationRecord = JSON.parse(implementation.stdout);
  assertRun(run('task', id, 'complete', 'T-1', '--actor', 'developer-1', '--execution', implementationRecord.id), 0, 'task implementation lacked evidence');
  for (let index = 1; index < developers.length; index++) {
    assertRun(run('task', id, 'start', taskIds[index], '--actor', developers[index]), 0);
    const implementationTest = write(`implementation-${taskIds[index]}.test.mjs`, "import test from 'node:test'; import assert from 'node:assert/strict'; test('implementation check', () => assert.equal(2 + 2, 4));\n");
    const result = run('run', id, '--actor', developers[index], '--command', process.execPath, '--args', JSON.stringify(testArgs(implementationTest)), '--task', taskIds[index]);
    assertRun(result, 0);
    assertRun(run('task', id, 'complete', taskIds[index], '--actor', developers[index], '--execution', JSON.parse(result.stdout).id), 0);
  }
  assert.equal(JSON.parse(run('status', id).stdout).state.tasks[0].status, 'READY_FOR_QA');
  transition(id, 'QA_VALIDATION');
  const qaRecords = [];
  for (const taskId of taskIds) {
    const result = runQaTest(id, `${taskId}-qa.test.mjs`, taskId);
    assertRun(result, 0, `QA test command failed for ${taskId}`);
    qaRecords.push(JSON.parse(result.stdout));
  }
  const qaRecord = qaRecords[0];
  write('qa-pass.md', qaReport('| Unit tests | PASS | EXECUTION:' + qaRecord.id + ' |', qaRecords.map((record) => qaLine(id, record)), 'PASS', ['acceptance', 'integration', 'regression', 'security'].map((type, index) => [type, qaRecords[index].id])));
  assert.equal((fs.readFileSync(path.join(temp, 'qa-pass.md'), 'utf8').match(/^VALIDATION:/gm) || []).length, 4);
  const qa = run('check', 'qa-pass.md', '--qa', '--id', id);
  assertRun(qa, 0, 'valid QA evidence failed');
  const qaLines = fs.readFileSync(path.join(temp, 'qa-pass.md'), 'utf8').split(/\r?\n/);
  const validationIndexes = qaLines.flatMap((line, index) => line.startsWith('VALIDATION:') ? [index] : []);
  const acceptanceExecution = qaLines[validationIndexes[0]].split('EXECUTION:')[1];
  qaLines[validationIndexes[1]] = qaLines[validationIndexes[1]].replace(/EXECUTION:[0-9a-f-]{36}/i, `EXECUTION:${acceptanceExecution}`);
  write('qa-duplicate-validation.md', qaLines.join('\n'));
  const duplicateValidation = run('check', 'qa-duplicate-validation.md', '--qa', '--id', id);
  assertRun(duplicateValidation, 1, 'one successful execution was reused to claim multiple validation types');
  assert.ok(JSON.parse(duplicateValidation.stdout).results[0].problems.includes('each validation type requires a distinct execution record'));
  assertRun(run('check', 'qa-pass.md', '--qa', '--id', id), 0, 'valid QA evidence did not restore the passing QA state');
  for (let index = 0; index < taskIds.length; index++)
    assertRun(run('task', id, 'verify', taskIds[index], '--actor', 'qa-engineer', '--execution', qaRecords[index].id), 0);
  assert.equal(transition(id, 'AUTHORITY_REVIEW'), 'AUTHORITY_REVIEW');
  assert.equal(transition(id, 'IMPLEMENTATION_REVIEW'), 'IMPLEMENTATION_REVIEW');
  const reviewRoot = path.join('.lx-congress', 'records', 'proposals', id, 'shoura-review');
  const criteria = proposalBody().match(/^## Acceptance criteria\n([\s\S]*?)\n## Expected results/m)[1].split('\n').filter((line) => line.startsWith('- ')).map((line) => line.slice(2));
  for (const member of JSON.parse(run('status', id).stdout).state.panels.shoura)
    write(path.join(reviewRoot, `${member}.md`), `DECISION: VERIFIED\nIMPLEMENTED: All acceptance criteria pass recorded QA.\nNOT_IMPLEMENTED: None.\nPARTIALLY_IMPLEMENTED: None.\nDEVIATIONS: None.\nFAILED_TESTS: None.\nEVIDENCE: Delivery report and passing QA record.\nREMAINING_RISKS: Runtime cannot authenticate local report authors.\nREQUIRED_CORRECTIONS: None.\nFINAL_RECOMMENDATION: Accept implementation.\n${criteria.map((criterion) => `| ${criterion} | IMPLEMENTED | Evidence: delivery report and passing QA |`).join('\n')}\n`);
  assertRun(run('review', id, '--dir', reviewRoot), 0, 'independent Shoura implementation review failed');
  assert.ok(fs.existsSync(path.join(temp, '.lx-congress', 'records', 'proposals', id, 'report', 'final-review-v1.md')));
  assert.equal(transition(id, 'PRESIDENT_ACCEPTANCE'), 'PRESIDENT_ACCEPTANCE');
  const delivery = write('delivery.md', 'Implementation task completed. QA ran the recorded passing command. Presidential acceptance remains pending.\n');
  const report = run('report', id, '--kind', 'delivery', '--body-file', delivery);
  assertRun(report, 0, 'final delivery report failed');
  assert.equal(JSON.parse(report.stdout).file, `.lx-congress/records/proposals/${id}/report/authority-delivery-v1.md`);
  assert.ok(fs.existsSync(path.join(temp, JSON.parse(report.stdout).file)));
  assertRun(run('state', id, '--to', 'COMPLETED'), 1, 'completion without acceptance passed');
  assertRun(run('state', id, '--to', 'COMPLETED', '--acceptance', 'ACCEPT', '--actor', 'PRESIDENT'), 1, 'caller-supplied acceptance passed without a console');
});

test('failed Authority tasks record retry state and stop after two retries', () => {
  const id = createProposal('simple');
  authorizeAuthority(id);
  assertRun(run('task', id, 'add', '--actor', 'authority-manager', '--task-id', 'T-RETRY', '--owner', 'developer-1', '--text', 'Implement the approved work and preserve the assigned file boundary.', '--files', 'src/retry.mjs'), 0);
  assertRun(run('task', id, 'start', 'T-RETRY', '--actor', 'developer-1'), 0);
  const failedTest = write('dev-fail.test.mjs', "import test from 'node:test'; import assert from 'node:assert/strict'; test('task check', () => assert.equal(1, 2));\n");
  const failed = run('run', id, '--actor', 'developer-1', '--command', process.execPath, '--args', JSON.stringify(testArgs(failedTest)), '--task', 'T-RETRY');
  assertRun(failed, 1, 'failed task command returned success');
  assert.equal(JSON.parse(run('status', id).stdout).state.tasks[0].status, 'FAILED');
  assertRun(run('task', id, 'retry', 'T-RETRY', '--actor', 'developer-1'), 0);
  assertRun(run('task', id, 'start', 'T-RETRY', '--actor', 'developer-1'), 0);
  const passFile = write('retry-pass.test.mjs', "import test from 'node:test'; import assert from 'node:assert/strict'; test('pass', () => assert.ok(true));\n");
  const passed = run('run', id, '--actor', 'developer-1', '--command', process.execPath, '--args', JSON.stringify(testArgs(passFile)), '--task', 'T-RETRY');
  assertRun(passed, 0, 'retry test command failed');
  const passedRecord = JSON.parse(passed.stdout);
  assertRun(run('task', id, 'complete', 'T-RETRY', '--actor', 'developer-1', '--execution', passedRecord.id), 0);
  assertRun(run('task', id, 'retry', 'T-RETRY', '--actor', 'developer-1'), 1, 'verified-for-QA task accepted retry');
});

test('Proposal and Plan content hashes block stale execution authorization', () => {
  const proposalId = createProposal('simple');
  authorizeAuthority(proposalId);
  const state = JSON.parse(run('status', proposalId).stdout).state;
  const plan = path.join(temp, state.planPath);
  const planBody = fs.readFileSync(plan, 'utf8');
  fs.writeFileSync(plan, `${planBody}\nPost-approval change.\n`);
  const planRun = run('run', proposalId, '--actor', 'developer-1', '--command', process.execPath, '--args', JSON.stringify(['-e', 'process.exit(0)']), '--task', 'missing');
  assertRun(planRun, 1, 'modified Plan retained execution authorization');
  assert.match(planRun.stderr, /CG-EXEC-002|CG-EXEC-006/);

  const proposalId2 = createProposal('simple');
  authorizeAuthority(proposalId2);
  const state2 = JSON.parse(run('status', proposalId2).stdout).state;
  const proposalFile = path.join(temp, '.lx-congress', 'records', 'proposals', proposalId2, 'report', `proposal-v${state2.version}.md`);
  fs.appendFileSync(proposalFile, '\nPost-approval scope change.\n');
  const proposalRun = run('run', proposalId2, '--actor', 'developer-1', '--command', process.execPath, '--args', JSON.stringify(['-e', 'process.exit(0)']), '--task', 'missing');
  assertRun(proposalRun, 1, 'modified Proposal retained execution authorization');
  assert.match(proposalRun.stderr, /CG-EXEC-001|CG-EXEC-003|CG-EXEC-007/);
});
