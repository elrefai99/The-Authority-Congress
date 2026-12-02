import { test } from 'node:test';
import { root, runtime, temp, run, assertRun, write, proposalBody, seedCongressRound, planBody, createProposal, transition, startCongress, voteFile, writeVotes, passCongress, prepareShoura, authorizeAuthority, runQaTest, qaLine, qaReport } from './runtime-helpers.mjs';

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
